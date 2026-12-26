# Rules for working in this repo

## Version number

- **Every change bumps the patch number** (0.6.1 → 0.6.2), as part of the same change. One finished request is one change, however many files it touches.
- **Every deploy to GitHub bumps the minor number and sets the patch back to 0** (0.6.2 → 0.7.0). Bump it before the commit that goes live, then tag that commit with the same number (`v0.7.0`). The bump for a deploy replaces the patch bump. Deploy only when asked to.

The version is `MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj`. It appears there twice (Debug and Release): change both to the same number. Read it again just before bumping, since other sessions may have changed it. The title screen reads it from there. The `version` in `package.json` isn't used, so leave it alone.
