# Privacy Policy — eWeLink Monitor

**Last updated:** 2026-08-07

This policy describes how the **eWeLink Monitor** Chrome extension (“the Extension”) handles information.

## Summary

The Extension runs locally in your browser. It does **not** operate our own backend for storing your account data. Credentials and settings stay in Chrome local storage on your device. Network traffic goes only to the services needed for the Extension’s features (eWeLink / CoolKit APIs and MEA’s public site for Ft rates).

## Data we handle

Depending on how you use the Extension, it may process:

- **Authentication information** — eWeLink developer App ID and App Secret that you enter, and OAuth access / refresh tokens
- **Account / device identifiers** — eWeLink user apikey, device IDs, and device names
- **User activity / energy data** — device online status, switch state, meter readings (e.g. power, voltage, current, kWh), billing cycle settings, estimated bill results, and optional energy history you import

We do **not** collect payment card numbers, health data, your general browsing history, or content from unrelated websites.

## How data is used

Data is used only to provide the Extension’s features:

- Sign in to eWeLink and keep your session
- List, monitor, and control devices you choose
- Estimate MEA (non-TOU) electricity bills and show energy history
- Schedule billing cycle close / Ft refresh via Chrome alarms

## Where data is stored

- On your device via `chrome.storage.local`
- Temporarily in memory while the Extension is running (including realtime WebSocket traffic in the Monitor tab, which is not persisted after the popup closes; duplicate `d_seq` highlighting is display-only)

We do not sell your data. We do not use your data for advertising.

## Third-party services

When you use the Extension, requests are sent to:

- **CoolKit / eWeLink** (`*.coolkit.cc`, `*.coolkit.cn`, including WebSocket gateways) — authentication, device and energy APIs
- **Metropolitan Electricity Authority (MEA)** (`www.mea.or.th`) — public Ft rate information for estimates

Those services are governed by their own privacy policies. The Extension does not control how they process data once received.

## Permissions (high level)

- **storage** — save settings, tokens, and billing data locally  
- **identity** — eWeLink OAuth via `chrome.identity.launchWebAuthFlow`  
- **alarms** — schedule billing cycle close and Ft refresh  
- **Host access** — CoolKit / eWeLink HTTPS+WSS and MEA HTTPS only  

## Your choices

- You can clear Extension data, remove App ID/Secret, or uninstall the Extension at any time in Chrome.
- You can log out to remove stored OAuth tokens from local storage (as implemented by the Extension’s logout flow).

## Limited Use

The use of information received by this Extension is limited to providing or improving its disclosed single purpose: monitoring/controlling eWeLink devices and estimating MEA electricity bills. Practices are intended to comply with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including Limited Use requirements.

## Contact

Publisher contact: use the email verified on the Chrome Web Store listing for this Extension.  
Project / support: https://github.com/plugpogpag/Vite-React-Ewelink-Monitor/issues

## Changes

We may update this policy when the Extension’s data practices change. The “Last updated” date at the top will be revised accordingly.
