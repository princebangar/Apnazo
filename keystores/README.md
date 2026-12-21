# Android upload keystore

One file, `apnazo-upload.jks`, holds the signing keys of all three Apnazo apps:

| Key alias | App |
|---|---|
| `apnazo-user` | `com.apnazo.user` |
| `apnazo-rider` | `com.apnazo.rider` |
| `apnazo-partner` | `com.apnazo.partner` |

Only Apnazo keys belong here. Git tracks only this README; the `.jks` file is ignored and must never be committed, because the GitHub repository is public.

- **No passwords here.** The file and its three keys use one password. A release build reads it from the `APNAZO_*` lines in `~/.gradle/gradle.properties`.
- The developer panel (`/developer/app-keys`) can also store the password, encrypted.
- Keep a backup of the `.jks` file and the password outside this machine. Without them an app published with these keys cannot be updated in the usual way.
