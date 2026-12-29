# The app on phones and computers

Family Vault can be installed like an app, with its own symbol and window. It is the same web page, so there is nothing to download from a store.

- **Install:** My account, "App on this device". Chrome and Edge show an Install button. On an iPhone or iPad: open the page in Safari, tap Share, then Add to Home Screen, and log in once more in the app. Phones are asked once after logging in.
- **Without a connection** the app opens and says so. It shows no information, because nothing private is kept on the device. What was being typed stays, and the app continues by itself when the connection is back.
- **New versions:** the app looks for one at every start, and every hour when it is opened again. A message offers it, so nothing typed is lost. If it is not accepted, it is used at the next start.
- **Camera:** on touch screens, "Take a photo" is beside every field for documents and photos. Several photos can be taken one after the other. They are named after the date and time.
- **PDF previews** can be enlarged with + and −.

## How it works

- `/sw.js` is `apps/frontend/public/sw.js` with a list of all public files, added by `modules/app-shell`. `/version.json` names the running version: the one from `package.json` and a checksum of the files.
- The service worker needs HTTPS or `localhost`. Without it everything else works the same.
- While developing, a changed file is shown after loading the page twice, or once with "Update on reload" in the browser's developer tools.
