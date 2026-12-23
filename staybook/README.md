# Staybook Owner

A phone-first register for a paying guest accommodation. The owner enters the property name, floors, room numbers, bed counts, residents and payments. A fresh register contains zero rooms and zero residents.

## Start a register

1. On Overview, choose **Set PG name** and **Add your first room**. Type a floor, room number and bed count for each actual room. Rooms on the same floor appear together.
2. Open a room, choose **Add resident**, then enter the resident’s name, joining date, individual rent, advance and phone number. Use zero if no advance was paid. Food, water and electricity are included in the monthly rent.
3. Use **Rent calendar** to review bills. The first bill falls one month after joining. Later bills use the original joining day, clamped to the last day of shorter months. Each roommate has an independent rent cycle.
4. Record full, partial or early payments against the resident’s bill. A refundable advance has a separate transaction history. Move-out stops subsequent billing and reminder schedules.

## Owner notifications and resident messages

On the owner's Android phone go to **Settings & backup → Enable owner alerts**, then allow notifications. On a due date, the phone checks the unpaid amount and displays the resident, room and balance. An owner can use just these alerts to follow up personally.

To contact residents automatically, enable **SMS** in Settings, allow SMS permission, set a default SMS SIM and select the due-date SMS option for the relevant resident. The phone can send a payment reminder to the number the owner saved. Reminders are scheduled from 9 AM India time on the rent anniversary. Fully settled bills are skipped. Carrier delivery and system permission availability depend on the phone. See android/README.md for Android details. The browser supports manual WhatsApp drafts and recurring calendar files.

## Data and upgrades

Financial records stay in the browser or Android installation used for entry. Choose one main device and export private JSON backups regularly. The owner register on the existing web address keeps its own previously entered records. Each origin has independent storage, so use backup and restore when moving to a different website or APK. Import the personal register from earlier editions. After migration, turn off reminders in the old Android app and enable the desired reminders on just the new device.

## Run the project

- Web app: open the project folder in VS Code and run `py -m http.server 8000 --directory dist` on Windows, or `python3 -m http.server 8000 --directory dist` on Linux/macOS. Open http://localhost:8000.
- Billing checks: with Node 20 or newer, run `node tests/billing.mjs` and `node tests/rent.mjs`.
- Android: open android/ in Android Studio and follow android/README.md. For deployment, put the signed APK at dist/downloads/Staybook-Owner.apk.
- Static hosting: deploy dist/ on an HTTPS host. No server credentials or tenant data belong in the published source.

This version uses a single-device register with manual backups. A multi-staff or multi-device deployment would need authenticated accounts, access controls, database sync and recovery.


## Live demos and historical Android builds

- [Staybook Owner](https://staybook-owner.vercel.app/)
- [Original Staybook](https://sri-lakshmi-pg-staybook.redborage8.chatgpt.site/)
- [APK downloads & checksums](releases/)

The APK archives were checked for ZIP integrity; install and SMS behavior require testing on a physical Android phone.

## Recovered web distribution packages and regression checks

The published Staybook Site source matches the existing GitHub Android and web code. The downloadable bundles in `dist/downloads/` were recovered from that Site. The billing and rent regression scripts both passed on December 23, 2026: `node tests/billing.mjs` and `node tests/rent.mjs`. This verifies date, amount and ledger logic, not actual Android delivery.
