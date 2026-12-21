# Android upload keystores

Put these three files here:

| File | App |
|---|---|
| `apnazo-user-upload.jks` | `com.apnazo.user` |
| `apnazo-rider-upload.jks` | `com.apnazo.rider` |
| `apnazo-partner-upload.jks` | `com.apnazo.partner` |

Git tracks only the `.jks` files and this README in this folder.

- **No passwords here.** Store password, key alias and key password are saved in the developer panel: `/developer/app-keys`.
- A release build reads them from `~/.gradle/gradle.properties`; the panel has a button that copies those lines.
- Keep this repository private: anyone who can read it can download the keystores, including from git history.
