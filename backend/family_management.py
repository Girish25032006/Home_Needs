
import os
import re
import secrets
import hashlib
import json
import urllib.request
import urllib.error

from datetime import datetime, timedelta

from dotenv import load_dotenv
from flask import Blueprint, request, jsonify, session

from database import get_connection


load_dotenv()

family_bp = Blueprint('family', __name__)

# Google Apps Script email service (HTTPS)
GOOGLE_APPS_SCRIPT_URL = os.getenv('GOOGLE_APPS_SCRIPT_URL', '').strip()
HOMYCARE_EMAIL_SECRET = os.getenv('HOMYCARE_EMAIL_SECRET', '').strip()

FRONTEND_URL = os.getenv(
    'FRONTEND_URL',
    'http://10.218.97.131:5173'
).rstrip('/')

INVITATION_EXPIRY_HOURS = 24


# ============================================================
# GET ACTIVE FAMILY ID
# ============================================================

def get_active_family_id(cursor, user_id):

    cursor.execute("""
        SELECT family_id
        FROM family_members
        WHERE user_id = %s
          AND status = 'active'
        ORDER BY id ASC
        LIMIT 1
    """, (user_id,))

    family = cursor.fetchone()

    return family['family_id'] if family else None


# ============================================================
# SEND FAMILY INVITATION EMAIL
# ============================================================

def send_family_invitation_email(email, family_name, inviter_name, invitation_link):
    """Send a family invitation through the Google Apps Script HTTPS endpoint."""

    if not GOOGLE_APPS_SCRIPT_URL:
        raise RuntimeError('GOOGLE_APPS_SCRIPT_URL is not configured in Render.')

    if not HOMYCARE_EMAIL_SECRET:
        raise RuntimeError('HOMYCARE_EMAIL_SECRET is not configured in Render.')

    if not GOOGLE_APPS_SCRIPT_URL.startswith('https://script.google.com/macros/s/') or not GOOGLE_APPS_SCRIPT_URL.endswith('/exec'):
        raise RuntimeError('GOOGLE_APPS_SCRIPT_URL must be the deployed Apps Script /exec URL.')

    payload = {
        'secret': HOMYCARE_EMAIL_SECRET,
        'email': email,
        'familyName': family_name,
        'inviterName': inviter_name,
        'invitationLink': invitation_link
    }

    request_data = json.dumps(payload).encode('utf-8')
    req = urllib.request.Request(
        GOOGLE_APPS_SCRIPT_URL,
        data=request_data,
        headers={
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        },
        method='POST'
    )

    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            response_text = response.read().decode('utf-8')
    except urllib.error.HTTPError as error:
        error_body = error.read().decode('utf-8', errors='replace')
        raise RuntimeError(
            f'Google Apps Script returned HTTP {error.code}: {error_body[:500]}'
        ) from error
    except urllib.error.URLError as error:
        raise RuntimeError(
            f'Could not connect to Google Apps Script: {error.reason}'
        ) from error

    try:
        result = json.loads(response_text)
    except json.JSONDecodeError as error:
        raise RuntimeError(
            'Google Apps Script returned an unexpected response. Check that the Web App is deployed and accessible.'
        ) from error

    if not result.get('success'):
        raise RuntimeError(
            result.get('message', 'Google Apps Script could not send the invitation email.')
        )


# ============================================================
# GET FAMILY DETAILS AND ACTIVE MEMBERS
# ============================================================

@family_bp.route('/family', methods=['GET'])
def get_family_details():

    user_id = session.get('user_id')

    if not user_id:
        return jsonify({
            'success': False,
            'message': 'Unauthorized. Please login.'
        }), 401

    conn = None
    cursor = None

    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)

        family_id = get_active_family_id(cursor, user_id)

        if not family_id:
            return jsonify({
                'success': False,
                'message': 'You are not an active family member.'
            }), 404

        cursor.execute("""
            SELECT id, family_name, created_by, created_at
            FROM families
            WHERE id = %s
        """, (family_id,))

        family = cursor.fetchone()

        if not family:
            return jsonify({
                'success': False,
                'message': 'Family not found.'
            }), 404

        cursor.execute("""
            SELECT
                fm.id AS member_id,
                fm.family_id,
                fm.user_id,
                u.name,
                u.email,
                fm.role,
                fm.status,
                fm.joined_at
            FROM family_members fm
            INNER JOIN users u ON u.id = fm.user_id
            WHERE fm.family_id = %s
              AND fm.status = 'active'
            ORDER BY fm.joined_at ASC, fm.id ASC
        """, (family_id,))

        members = cursor.fetchall()

        return jsonify({
            'success': True,
            'family': family,
            'members': members,
            'active_member_count': len(members),
            'current_member_role': next((member.get('role') for member in members if int(member.get('user_id') or 0) == int(user_id)), 'member')
        }), 200

    except Exception as e:

        print('Get family details error:', str(e))

        return jsonify({
            'success': False,
            'message': 'Unable to load family details.'
        }), 500

    finally:

        if cursor:
            cursor.close()

        if conn:
            conn.close()


# ============================================================
# CREATE AND SEND FAMILY INVITATION
# ============================================================

@family_bp.route('/family/invitations', methods=['POST'])
def create_family_invitation():

    user_id = session.get('user_id')

    if not user_id:
        return jsonify({
            'success': False,
            'message': 'Unauthorized. Please login.'
        }), 401

    data = request.get_json(silent=True) or {}

    invited_email = str(data.get('email', '')).strip().lower()

    if not invited_email:
        return jsonify({
            'success': False,
            'message': 'Email address is required.'
        }), 400

    if not re.fullmatch(r'^[^\s@]+@[^\s@]+\.[^\s@]+$', invited_email):
        return jsonify({
            'success': False,
            'message': 'Please enter a valid email address.'
        }), 400

    if len(invited_email) > 150:
        return jsonify({
            'success': False,
            'message': 'Email address is too long.'
        }), 400

    conn = None
    cursor = None

    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)

        family_id = get_active_family_id(cursor, user_id)

        if not family_id:
            return jsonify({
                'success': False,
                'message': 'You are not an active family member.'
            }), 403

        # Only family admins can invite members.
        cursor.execute("""
            SELECT role
            FROM family_members
            WHERE family_id = %s
              AND user_id = %s
              AND status = 'active'
            LIMIT 1
        """, (family_id, user_id))

        membership = cursor.fetchone()

        if not membership or membership['role'] != 'admin':
            return jsonify({
                'success': False,
                'message': 'Only family admins can invite members.'
            }), 403

        # Get family and inviter information.
        cursor.execute("""
            SELECT f.family_name, u.name
            FROM families f
            INNER JOIN users u ON u.id = %s
            WHERE f.id = %s
        """, (user_id, family_id))

        details = cursor.fetchone()

        if not details:
            return jsonify({
                'success': False,
                'message': 'Family information not found.'
            }), 404

        # Do not invite someone who is already an active member.
        cursor.execute("""
            SELECT fm.status
            FROM family_members fm
            INNER JOIN users u ON u.id = fm.user_id
            WHERE fm.family_id = %s
              AND LOWER(u.email) = %s
              AND fm.status = 'active'
            LIMIT 1
        """, (family_id, invited_email))

        if cursor.fetchone():
            return jsonify({
                'success': False,
                'message': 'This person is already an active family member.'
            }), 409

        # An account already belonging to another family cannot
        # join this family under the current one-family-per-user rule.
        cursor.execute("""
            SELECT fm.family_id
            FROM family_members fm
            INNER JOIN users u ON u.id = fm.user_id
            WHERE LOWER(u.email) = %s
              AND fm.status = 'active'
            LIMIT 1
        """, (invited_email,))

        existing_membership = cursor.fetchone()

        if existing_membership:
            return jsonify({
                'success': False,
                'message': 'This account already belongs to another active family.'
            }), 409

        # Check for an existing unexpired pending invitation.
        cursor.execute("""
            SELECT id
            FROM family_invitations
            WHERE family_id = %s
              AND invited_email = %s
              AND status = 'pending'
              AND expires_at > NOW()
            LIMIT 1
        """, (family_id, invited_email))

        if cursor.fetchone():
            return jsonify({
                'success': False,
                'message': 'A pending invitation already exists for this email.'
            }), 409

        # Generate a secure random token.
        invitation_token = secrets.token_urlsafe(32)

        # Store only the SHA-256 hash in the database.
        token_hash = hashlib.sha256(
            invitation_token.encode('utf-8')
        ).hexdigest()

        expires_at = datetime.now() + timedelta(
            hours=INVITATION_EXPIRY_HOURS
        )

        # Store invitation.
        cursor.execute("""
            INSERT INTO family_invitations (
                family_id,
                invited_email,
                invited_by,
                token_hash,
                status,
                expires_at
            )
            VALUES (%s, %s, %s, %s, 'pending', %s)
        """, (
            family_id,
            invited_email,
            user_id,
            token_hash,
            expires_at
        ))

        invitation_link = (
            f"{FRONTEND_URL}/accept-family-invitation"
            f"?token={invitation_token}"
        )

        # Send the invitation email.
        send_family_invitation_email(
            invited_email,
            details['family_name'],
            details['name'],
            invitation_link
        )

        conn.commit()

        return jsonify({
            'success': True,
            'message': 'Family invitation sent successfully.',
            'email': invited_email,
            'expires_at': expires_at.isoformat()
        }), 201

    except Exception as e:

        if conn:
            conn.rollback()

        print('Create family invitation error:', str(e))

        return jsonify({
            'success': False,
            'message': 'Unable to send family invitation.'
        }), 500

    finally:

        if cursor:
            cursor.close()

        if conn:
            conn.close()








# ============================================================
# ACCEPT FAMILY INVITATION
# ============================================================

@family_bp.route('/family/invitations/accept', methods=['POST'])
def accept_family_invitation():

    user_id = session.get('user_id')

    if not user_id:
        return jsonify({
            'success': False,
            'message': 'Please login before accepting the invitation.'
        }), 401

    data = request.get_json(silent=True) or {}

    token = str(data.get('token', '')).strip()

    if not token:
        return jsonify({
            'success': False,
            'message': 'Invitation token is required.'
        }), 400

    # Hash the received token to match the stored token_hash.
    token_hash = hashlib.sha256(
        token.encode('utf-8')
    ).hexdigest()

    conn = None
    cursor = None

    try:
        conn = get_connection()
        cursor = conn.cursor(dictionary=True)

        # Get the logged-in user's verified email.
        cursor.execute("""
            SELECT id, email, email_verified
            FROM users
            WHERE id = %s
            LIMIT 1
        """, (user_id,))

        user = cursor.fetchone()

        if not user:
            return jsonify({
                'success': False,
                'message': 'User account not found.'
            }), 404

        if not user.get('email_verified', 1):
            return jsonify({
                'success': False,
                'message': 'Please verify your email before accepting.'
            }), 403

        # Lock the invitation while processing acceptance.
        cursor.execute("""
            SELECT
                id,
                family_id,
                invited_email,
                status,
                expires_at
            FROM family_invitations
            WHERE token_hash = %s
            LIMIT 1
            FOR UPDATE
        """, (token_hash,))

        invitation = cursor.fetchone()

        if not invitation:
            return jsonify({
                'success': False,
                'message': 'Invalid invitation link.'
            }), 404

        if invitation['status'] != 'pending':
            return jsonify({
                'success': False,
                'message': 'This invitation is no longer pending.'
            }), 409

        # Check invitation expiry.
        if invitation['expires_at'] <= datetime.now():

            cursor.execute("""
                UPDATE family_invitations
                SET status = 'expired'
                WHERE id = %s
                  AND status = 'pending'
            """, (invitation['id'],))

            conn.commit()

            return jsonify({
                'success': False,
                'message': 'This invitation has expired.'
            }), 410

        # The logged-in account must match the invited email.
        if user['email'].strip().lower() != invitation['invited_email'].strip().lower():
            return jsonify({
                'success': False,
                'message': 'Please login using the email address that received this invitation.'
            }), 403

        family_id = invitation['family_id']

        # Check whether this account already has a family membership.
        cursor.execute("""
            SELECT id, family_id, status
            FROM family_members
            WHERE user_id = %s
            LIMIT 1
            FOR UPDATE
        """, (user_id,))

        existing_membership = cursor.fetchone()

        if existing_membership:

            if existing_membership['family_id'] != family_id:
                return jsonify({
                    'success': False,
                    'message': 'This account already belongs to another family.'
                }), 409

            if existing_membership['status'] == 'active':
                return jsonify({
                    'success': False,
                    'message': 'You are already an active member of this family.'
                }), 409

            # Reactivate an inactive membership in the same family.
            cursor.execute("""
                UPDATE family_members
                SET status = 'active',
                    role = 'member',
                    joined_at = CURRENT_TIMESTAMP
                WHERE id = %s
            """, (existing_membership['id'],))

        else:

            # Add the invited user to the family.
            cursor.execute("""
                INSERT INTO family_members (
                    family_id,
                    user_id,
                    role,
                    status,
                    joined_at
                )
                VALUES (%s, %s, 'member', 'active', CURRENT_TIMESTAMP)
            """, (family_id, user_id))

        # Mark invitation as accepted.
        cursor.execute("""
            UPDATE family_invitations
            SET status = 'accepted',
                accepted_by = %s,
                accepted_at = CURRENT_TIMESTAMP
            WHERE id = %s
              AND status = 'pending'
        """, (user_id, invitation['id']))

        conn.commit()

        return jsonify({
            'success': True,
            'message': 'You have successfully joined the family.',
            'family_id': family_id,
            'user_id': user_id,
            'role': 'member'
        }), 200

    except Exception as e:

        if conn:
            conn.rollback()

        print('Accept family invitation error:', str(e))

        return jsonify({
            'success': False,
            'message': 'Unable to accept the family invitation.'
        }), 500

    finally:

        if cursor:
            cursor.close()

        if conn:
            conn.close()

