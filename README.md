# kharcha
Kharcha - a small PWA expense tracker in INR with a monthly budget and Need/Want/Savings limits.

Data lives in the browser by default. Optional cloud sync stores it in your own
Firebase project, so it is backed up and shared across devices.

## Cloud sync (Firebase, free)

Users only tap **Settings > Cloud sync > Sign in** and pick their Google
account. The steps below are a one-time setup for the app owner. All users share
one Firebase project, and each user's data is kept under their own account id.
The free-plan limits below are shared by all users. The owner can see the data
in the Firebase console. Without the setup, the section stays hidden.

Cloud sync uses Google sign-in and Cloud Firestore. It runs on Firebase's free
Spark plan (no card needed): 1 GiB storage, 50k reads and 20k writes per day.
That is far more than a personal expense tracker uses. The app still works
offline and syncs when it is back online.

1. Create a project at <https://console.firebase.google.com> (skip Analytics).
2. **Build > Authentication > Sign-in method**: enable **Google**.
3. **Authentication > Settings > Authorized domains**: add the domain that
   serves the app, for example `nikhil-sapdev.github.io`.
4. **Build > Firestore Database**: create a database, then paste
   [firestore.rules](firestore.rules) into the **Rules** tab and publish.
5. **Project settings > Your apps**: add a **Web** app and copy its config.
6. Copy [.env.example](.env.example) to `.env.local` and fill in the values.
   For GitHub Pages builds, provide the same four `VITE_FIREBASE_*` values to
   the build step (for example as repository variables).
7. Run `npm run build` (or `npm run dev`), open **Settings > Cloud sync** and
   sign in.

Without these values the app builds as before and the Cloud sync section is
hidden.

How it syncs: each expense is a document under `users/<uid>/items`. The newer
edit wins per expense, and deletions sync as markers. Budget, limits and
categories sync as one settings document. The first sign-in merges this
device's data with what is already in the cloud.
