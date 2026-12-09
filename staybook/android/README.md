# Staybook Owner for Android

The signed Staybook-Owner.apk runs on Android 8 and newer. The app keeps its register on the owner's phone and includes the web interface for offline use.

## Move from Staybook or Staybook Rent

1. In the old app, open the live register and export its JSON backup. Keep the backup in a private place.
2. If automatic SMS is on in the old app, turn it off there before enabling it in Staybook Owner. Choose one phone and one installation to send reminders.
3. Install Staybook Owner, open its own register and restore the backup. Verify the residents, joining dates, rent balances and saved mobile numbers.
4. In the new app, enable owner notifications. Turn on automatic SMS and enroll each intended resident separately if you want tenant messages.

This build has a separate Android application ID, `in.gowda.staybook.owner`. It can be installed alongside both older apps without changing their records. Future in-place updates need a package with the same ID and signing key.

## Owner notifications

Enable owner alerts in the app. On Android 13 and newer, allow its notification permission. Earlier Android versions use the normal system notification setting. The **Rent due** notification channel must also be enabled. The notification shows the resident, room (if available), amount and due date. Tap to open the register. An owner alert works without a tenant phone number, SMS permission or a SIM.

Due dates follow the resident's joining day, starting the following month. Shorter months use their final day. The app schedules Android to wake at or after 9 AM India time on the due day. It restores alarms after reboot and package updates. Battery restrictions can delay Android alarms. Force-stopping the app suspends its alarms until it is opened again.

The app keeps separate once-per-resident, once-per-cycle records for owner alerts and SMS. A settled balance or a move-out cancels the reminder. Changes to a visible notification update its remaining unpaid amount. A notification you dismissed stays dismissed.

## Tenant SMS

Use the owner's default SMS SIM, enable automatic SMS, grant the Android permission and opt in the individual resident with the correct saved number. The message requests payment of the outstanding amount. Normal carrier SMS charges may apply. Android may restrict the SEND_SMS permission depending on the installer or device. The WhatsApp draft and manual reminder options remain available.

Submitted, sent, failed, and carrier-confirmed delivery are distinct states. After a failed or uncertain submission, use a manual reminder for that cycle. Reminders are skipped after the due day. The app uses the balances saved on the sending phone.

## Build

Open this folder in Android Studio with Java 17, Android SDK 35 and Gradle 8.9. Sync and use **Build > Generate App Bundles or APKs > Generate APKs** for a debug build. For releases, choose **Generate Signed Bundle or APK** and retain your signing key. The web application lives in the sibling `../dist/` directory. Distribution archives are excluded from the APK assets.
