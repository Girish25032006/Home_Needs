
import { Capacitor } from '@capacitor/core'
import { getToken, onMessage } from 'firebase/messaging'
import { PushNotifications } from '@capacitor/push-notifications'
import { LocalNotifications } from '@capacitor/local-notifications'
import { messagingPromise } from './firebase'
import API_URL from './api'


const VAPID_KEY =
  'BKn2v_sPvxBE3UXgOGVCRSnJlVx_MbWQbbv91_X9QCbbbdPJMuSEuf-HgeEDUDtsplr_rZdUMIlwAIkRkHDPt1c'

// IMPORTANT: Put your existing Firebase Web Push VAPID public key here.

let foregroundListenerRegistered = false
let nativeListenersRegistered = false
let initializationPromise = null

const isNative = Capacitor.isNativePlatform()

// -----------------------------------------
// COMMON: Save device token with Flask
// -----------------------------------------

async function saveTokenWithBackend(token, deviceName = 'Home Needs Device') {
  const response = await fetch(`${API_URL}/register-fcm-token`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      token,
      device_name: deviceName
    })
  })

  const result = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(result.message || `FCM registration failed: ${response.status}`)
  }

  console.log('FCM token registered:', result)
  return result
}

// -----------------------------------------
// ANDROID: Native notification listeners
// -----------------------------------------

async function registerNativeListeners() {
  if (nativeListenersRegistered) return

  // Create Android notification channel.
  await LocalNotifications.createChannel({
    id: 'home-needs-alerts',
    name: 'Home Needs Notifications',
    description: 'Household reminders and alerts',
    importance: 5,
    vibration: true,
    visibility: 1
  })

  // Receive FCM token from Firebase.
  await PushNotifications.addListener('registration', async token => {
    console.log('Android FCM token received.')

    try {
      await saveTokenWithBackend(token.value, 'Home Needs Android App')
    } catch (error) {
      console.error('Android token registration failed:', error)
    }
  })

  await PushNotifications.addListener('registrationError', error => {
    console.error('Android push registration error:', error)
  })

  // Receive notification while Android app is open.
  await PushNotifications.addListener(
    'pushNotificationReceived',
    async notification => {
      console.log('Android foreground notification received:', notification)

      const title = notification.title || 'Home Needs'
      const body =
        notification.body ||
        'You have a new household notification.'

      window.dispatchEvent(
        new CustomEvent('home-needs-notification', {
          detail: notification
        })
      )

      try {
        await LocalNotifications.schedule({
          notifications: [
            {
              id: Math.floor(Date.now() % 2147483647),
              title,
              body,
              channelId: 'home-needs-alerts',
              schedule: {
                at: new Date(Date.now() + 250)
              },
              extra: notification.data || {}
            }
          ]
        })

        console.log('Android foreground notification displayed.')
      } catch (error) {
        console.error('Local notification display failed:', error)
      }
    }
  )

  await PushNotifications.addListener(
    'pushNotificationActionPerformed',
    action => {
      console.log('Android notification tapped:', action)

      window.dispatchEvent(
        new CustomEvent('home-needs-notification-click', {
          detail: action
        })
      )
    }
  )

  nativeListenersRegistered = true
}

// -----------------------------------------
// ANDROID: Enable notifications
// -----------------------------------------

async function registerAndroidNotifications() {
  await registerNativeListeners()

  let pushPermission = await PushNotifications.checkPermissions()

  if (pushPermission.receive !== 'granted') {
    pushPermission = await PushNotifications.requestPermissions()
  }

  if (pushPermission.receive !== 'granted') {
    throw new Error('Please allow notifications in Android settings.')
  }

  let localPermission = await LocalNotifications.checkPermissions()

  if (localPermission.display !== 'granted') {
    localPermission = await LocalNotifications.requestPermissions()
  }

  if (localPermission.display !== 'granted') {
    throw new Error('Please allow local notifications on Android.')
  }

  await PushNotifications.register()

  console.log('Android push notifications enabled.')

  return {
    success: true,
    message: 'Android notifications enabled successfully.'
  }
}

// -----------------------------------------
// WEB: Firebase foreground listener
// -----------------------------------------

async function getReadyMessaging() {
  if (typeof window === 'undefined') {
    throw new Error('Notifications require a browser.')
  }

  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    throw new Error('This browser does not support notifications.')
  }

  if (!window.isSecureContext) {
    throw new Error('Notifications require a secure HTTPS connection.')
  }

  const messaging = await messagingPromise

  if (!messaging) {
    throw new Error('Firebase Messaging is unavailable.')
  }

  await navigator.serviceWorker.register('/firebase-messaging-sw.js')

  const registration = await navigator.serviceWorker.ready

  if (!registration.active) {
    throw new Error('Firebase service worker is not active.')
  }

  return { messaging, registration }
}

async function registerWebForegroundListener(messaging) {
  if (foregroundListenerRegistered || !messaging) return

  onMessage(messaging, async payload => {
    console.log('Web foreground FCM message received:', payload)

    const title =
      payload?.notification?.title ||
      payload?.data?.title ||
      'Home Needs'

    const body =
      payload?.notification?.body ||
      payload?.data?.body ||
      'You have a new household notification.'

    window.dispatchEvent(
      new CustomEvent('home-needs-notification', {
        detail: payload
      })
    )

    if (Notification.permission !== 'granted') return

    try {
      const registration = await navigator.serviceWorker.ready

      const tag =
        payload?.data?.notification_id ||
        `${payload?.data?.type || 'household'}-${payload?.data?.product_id || Date.now()}`

      await registration.showNotification(title, {
        body,
        icon: '/icons/icon-192.webp',
        badge: '/icons/icon-192.webp',
        tag: `home-needs-${tag}`,
        renotify: false,
        data: { url: '/' }
      })

      console.log('Web foreground notification displayed.')
    } catch (error) {
      console.error('Web notification display failed:', error)
    }
  })

  foregroundListenerRegistered = true
}

// -----------------------------------------
// INITIALIZE AFTER APP START
// -----------------------------------------

export async function initializeNotifications() {
  if (typeof window === 'undefined') return

  if (initializationPromise) return initializationPromise

  initializationPromise = (async () => {
    try {
      if (isNative) {
        const permission = await PushNotifications.checkPermissions()

        if (permission.receive !== 'granted') {
          console.log('Android notifications have not been enabled.')
          return
        }

        await registerNativeListeners()
        await PushNotifications.register()

        console.log('Android notification initialization completed.')
        return
      }

      if (!('Notification' in window) || Notification.permission !== 'granted') {
        console.log('Web notifications have not been enabled.')
        return
      }

      const { messaging, registration } = await getReadyMessaging()

      const token = await getToken(messaging, {
        vapidKey: VAPID_KEY,
        serviceWorkerRegistration: registration
      })

      if (!token) {
        throw new Error('Firebase could not generate an FCM token.')
      }

      await saveTokenWithBackend(token, navigator.userAgent)
      await registerWebForegroundListener(messaging)

      console.log('Web notification initialization completed.')
    } catch (error) {
      console.error('Notification initialization failed:', error)
    } finally {
      initializationPromise = null
    }
  })()

  return initializationPromise
}

// -----------------------------------------
// ENABLE NOTIFICATIONS BUTTON
// -----------------------------------------

export async function registerNotifications() {
  if (typeof window === 'undefined') {
    throw new Error('Notifications require a supported device.')
  }

  // Native Android
  if (isNative) {
    return await registerAndroidNotifications()
  }

  // Browser / Chrome
  const { messaging, registration } = await getReadyMessaging()

  let permission = Notification.permission

  if (permission !== 'granted') {
    permission = await Notification.requestPermission()
  }

  if (permission !== 'granted') {
    throw new Error('Please allow notifications in your browser settings.')
  }

  const token = await getToken(messaging, {
    vapidKey: VAPID_KEY,
    serviceWorkerRegistration: registration
  })

  if (!token) {
    throw new Error('Firebase could not generate an FCM token.')
  }

  await saveTokenWithBackend(token, navigator.userAgent)
  await registerWebForegroundListener(messaging)

  console.log('Web notifications enabled successfully.')

  return {
    success: true,
    message: 'Notifications enabled successfully.'
  }
}
