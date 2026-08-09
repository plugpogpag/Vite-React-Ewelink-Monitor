# Release packages

| File | Notes |
|------|-------|
| `ewelink-monitor-<version>-team.zip` | Internal Load unpacked (stable ID via manifest `key`) |

Rebuild:

```bash
npm run pack:team
```

## IDs

| Channel | Extension ID | eWeLink Redirect URI |
|---------|--------------|----------------------|
| Chrome Web Store | `djagojeiaclpncaokbconnjadlgcjmhm` | `https://djagojeiaclpncaokbconnjadlgcjmhm.chromiumapp.org` |
| Team zip (`manifest.key`) | `kpenolfmimlingpcjpeiilpmjbkpjpic` | `https://kpenolfmimlingpcjpeiilpmjbkpjpic.chromiumapp.org` |

eWeLink Free tier normally allows **one** redirect URI. Prefer the **Store** URI for production Login; swap temporarily only when debugging OAuth on Load unpacked. See root [`README.md`](../README.md).

Share only the `.zip` — never commit or send `extension.pem`.
