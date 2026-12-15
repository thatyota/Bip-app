# 🤖 Bip App

A retro Android app for your little keychain robot **Bip**. Connect over Bluetooth, feed him, give him a name, pick his face, and play **Pong** against him.

Free forever: GitHub Actions compiles the APK automatically and you install it straight on your phone.

> 🍏 **Android only!** This app uses Web Bluetooth, which Apple doesn't support — **it does not work on iPhone/iOS**.

![Bip](docs/screenshots/bip.png)

---

## ✨ Features

| Feature | What it does |
| --- | --- |
| 🍔 **Feeding** | Menu with 9 pixel-art foods (water, burger, bread, pizza, lasagna, tiramisu, fries, coffee, chocolate). |
| 😊 **17 animated faces** | Happy, sleeping, thinking, detective, Tetris, yawning, dizzy, crying, surprised, music, idea, confused, kawaii and more — all animated on screen. |
| 🏓 **Pong** | Play Pong against Bip over Bluetooth. |
| 📛 **Name him** | Give Bip a name (up to 14 letters) and he remembers it. |
| 🕐 **Hunger system** | Bip gets hungry over time — feed him to reset it. |
| 📱 **Zero-store install** | Download the APK directly from GitHub Releases. Updates install over the old app — your data stays. |

---

## 📸 Screenshots

> Take screenshots of the app and drop them in `docs/screenshots/`.

| Home | Feed menu | Pong |
| --- | --- | --- |
| ![Home](docs/screenshots/home.png) | ![Feed](docs/screenshots/feed.png) | ![Pong](docs/screenshots/pong.png) |

---

## 😊 The faces of Bip

Bip has 17 faces. Pick one in the app or let **Random mode** cycle through them.

| # | Face | What it does |
| --- | --- | --- |
| 0 | HAPPY | Default cheerful face |
| 6 | SLEEP | Closed eyes, big and small Z's floating up |
| 7 | THINK | Raised eyebrow and a comic thought cloud |
| 8 | DETECTIVE | Detective hat, monocle with chain, looks around |
| 9 | TETRIS | Eyes roll up and he plays Tetris alone until he wins (5 lines) or loses; happy or sad at the end |
| 10 | YAWN | Eyes close, mouth in "O", a tear rolls down |
| 11 | DIZZY | Spiral eyes and spinning stars |
| 12 | CRY | Shaky eyes, tears and a puddle on the floor |
| 13 | SURPRISE | Huge eyes, eyebrows up and a blinking "!" |
| 14 | MUSIC | Puts on headphones or wired earphones (random) and dances |
| 15 | IDEA | A lightbulb with rays lights up above his head |
| 16 | CONFUSED | One small eye, one big eye, tilted head, wobbling |

![Faces](docs/screenshots/faces.png)

### 🍔 The food menu

The **EAT** button opens a menu with 9 pixel-art foods. The drawings live in `src/assets/food/` and the list in `src/foods.js`.

| Water | Burger | Bread | Pizza | Lasagna | Tiramisu | Fries | Coffee | Chocolate |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 🚰 | 🍔 | 🍞 | 🍕 | 🍝 | 🍰 | 🍟 | ☕ | 🍫 |

---

## 📲 Download & install the app

### Part 1 — Set up GitHub (one time)

1. Create a free account at [github.com](https://github.com).
2. Click **+** (top right) → **New repository**.

- Name: `bip`
- Choose **Public** (public repos get free CI builds)
- Do **not** check "Add a README"
- **Create repository**

3. On the new page, click **uploading an existing file**.
4. Unzip `bip-app.zip` and **drag the CONTENTS of the folder** (not the folder itself) into the page. Everything must go up, including the hidden `.github` folder:

- Mac: open the folder and press `Cmd + Shift + .` to show hidden files.
- Windows: in Explorer, **View → Show → Hidden items**.
- Wait until all ~80 files are listed and click **Commit changes**.

5. If the `.github` folder didn't upload: **Add file → Create new file**, type the name `.github/workflows/build-apk.yml` (the slashes create the folders) and paste the contents of the file with the same name from the zip. **Commit changes**.

### Part 2 — Wait for the build

1. Open the **Actions** tab of the repo. If a green enable button appears, click it.
2. You'll see a run called **Compilar APK** (yellow circle). The first build takes 5–10 minutes.
3. When it turns ✔ green, the APK is ready.

- Red ✘? Open that run, copy the error text and ask whoever is helping you.

### Part 3 — Install on your phone

1. On the repo's main page, click **Releases** on the right → open the **latest release** → download the `.apk` file.
2. **The fixed link (the one to put in your QR code)** is this, replacing `YOUR-USER` with your GitHub username:

`https://github.com/YOUR-USER/bip/releases/latest/download/Bip.apk`

Open this link in Chrome on Android and the download starts right away.

3. Open the downloaded file. Android will ask to **allow installing unknown apps** from Chrome — accept (only needed once).
4. If Google Play Protect warns ("app not verified"), tap **More details → Install anyway**. This is normal — the app isn't on the Play Store.
5. Open **Bip**. On first launch it asks for Bluetooth permission. Accept.

## 🧷 QR code

Take the link from Part 3 and paste it into any free QR generator (e.g. qr-code-generator.com or qrcode-monkey.com). Anyone who scans the QR downloads the APK directly.

## 🔄 Updating the app

Changed something in the files? Edit them on GitHub (or upload them again) and **Commit**. GitHub builds a new version and the Part 3 link always serves the latest. Install over the old app — your data stays.

---

## 🔵 Bluetooth: if the app can't find Bip

- Power on Bip and make sure he's in pairing mode.
- Turn on Bluetooth on your phone.
- **Android 11 or older:** Android also requires **Location (GPS) enabled** to search for Bluetooth devices. Not the app tracking you — it's an Android rule.
- If you denied a permission by accident: Settings → Apps → Bip → Permissions → enable "Nearby devices" (or "Location").

---

## 🛠 Tech stack

- Web-based mobile app (HTML/CSS/JS) wrapped with [Capacitor](https://capacitorjs.com/) for Android
- Bluetooth LE communication with the robot
- Built automatically by **GitHub Actions**

## 📁 Project structure

```javascript
bip/
├── .github/workflows/build-apk.yml   # GitHub Actions: builds the APK
├── index.html                        # App screens & layout
├── src/
│   ├── main.js                       # Navigation, food menu, Bluetooth bridge
│   ├── face.js                       # Animated faces (eat, win, lose, random)
│   ├── foods.js                      # Food list
│   ├── style.css                     # Retro pixel style
│   └── assets/food/                  # Pixel-art food PNGs
└── README.md
```

---

## ⚠️ Notes

- **This app is Android-only.** It uses the Web Bluetooth API, which Apple does not support on iOS — it will not work on iPhone, even if you manage to install it.
- The repo is public: anyone can see the code.
- The APK is signed with a key that lives in the repo on purpose, so updates install over old versions. Fine for personal use; the Play Store would need a different key.

---

Made with ❤️ for little robots everywhere.
