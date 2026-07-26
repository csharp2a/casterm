# Version Update Checklist

**ALWAYS update ALL of these files before creating a new version tag:**

## Required Version Files

- [ ] `package.json` - `"version": "x.y.z"`
- [ ] `src-tauri/tauri.conf.json` - `"version": "x.y.z"`  
- [ ] `src-tauri/Cargo.toml` - `version = "x.y.z"`
- [ ] `src/main.ts` - Status bar version display
- [ ] `README.md` - Version badge URL
- [ ] `CHANGELOG.md` - Add new version section

## Pre-Build Verification

```bash
# Check all version references
grep -r "0.9.5" src-tauri/ package.json README.md 2>/dev/null | grep -v target/ | grep -v node_modules/
```

## Build Process

1. Update ALL version files listed above
2. Commit changes: `git add -A && git commit -m "chore: bump version to x.y.z"`
3. Push to main: `git push origin main`
4. Create and push tag: `git tag -a vx.y.z -m "Release vx.y.z" && git push origin vx.y.z`
5. Wait for GitHub Actions build to complete
6. Verify artifact filenames contain correct version

## Post-Build Verification

```bash
# Check release artifacts
gh release view vx.y.z --json assets | grep name
```

**REMINDER: The version in tauri.conf.json determines the artifact filenames!**
