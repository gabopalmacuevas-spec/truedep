# TrueDep

**Catch made-up packages, lookalike packages and leaked secrets in AI-written code.**

AI coding tools sometimes invent package names that do not exist. Attackers watch for those names,
register them, and fill them with malware ("slopsquatting"). AI tools also misspell real packages
and paste API keys straight into code. TrueDep checks for all three in a few seconds.

## What it does

TrueDep scans a project (or a package name before you install it) and flags three kinds of risk in AI-written code:

1. **Made-up packages**: dependencies that do not exist on npm or PyPI, or are empty placeholders, which attackers can register with malware.
2. **Lookalike packages**: names one typo away from a popular package (for example `expresss` instead of `express`).
3. **Leaked secrets**: API keys, tokens, private keys and passwords pasted into code. They are never printed in full.

```
$ npx truedep examples/bad-project

TrueDep 0.1.0: examples/bad-project

FAIL: 6 high-risk problems, 4 warnings

Packages (from package.json, requirements.txt)
  OK        [npm] express ^4.19.2
  WARN      [npm] expresss ^1.0.0
              - [medium] its latest version is 0.0.0, which usually means an empty placeholder or a squatted name.
              - [high] looks like the popular package "express" (one typo away). Did you mean "express"?
  MISSING   [npm] react-auth-magic-helper-pro ^2.1.0
              - [high] does not exist on npm. An AI may have made it up. Do not install it.
  ...

Secrets
  SECRET    config.js:3  AWS access key ID  AKIA****************  [high]
  ...
```


## What it checks

| Check | Example | Level |
|---|---|---|
| Package does not exist on npm / PyPI | an AI-invented `fastapi-smart-cache-pro` | high |
| Package is brand new **and** barely downloaded | created 3 days ago, 4 downloads | high |
| npm replaced the package with a security placeholder | latest version `0.0.1-security` | high |
| Name is one typo away from a popular package | `expresss`, `reqeusts` | medium (high if also suspicious) |
| Package is new, barely downloaded, or an empty `0.0.0` | | medium |
| API keys and tokens in code | AWS, GitHub, OpenAI, Anthropic, Stripe, Google, Slack, Hugging Face, private keys, database URLs with passwords | high |
| Hard-coded passwords, `.env` file not in `.gitignore` | `password = "hunter2hunter2"` | medium <!-- truedep:ignore --> |

Secrets are never printed in full: `AKIAIOSFODNN7EXAMPLE` is shown as `AKIA****************`. <!-- truedep:ignore -->

## Use it

You need [Node.js](https://nodejs.org) 20 or newer. Nothing else to install.

```
npx truedep            # scan the current folder
npx truedep path/to/project
npx truedep --json     # machine-readable output
npx truedep --help
```

| Option | What it does |
|---|---|
| `--json` | print the results as JSON |
| `--offline` | do not contact npm or PyPI (only lookalike and secret checks run) |
| `--fail-on high\|medium\|never` | when to exit with code 1 (default: `high`) |

**Exit codes:** `0` no problems at the `--fail-on` level, `1` problems found, `2` bad input.

To silence a line on purpose (for example a fake key in a test), add the comment `truedep:ignore` on that line.

## Check before you install

The dangerous moment is when an AI assistant types `npm install <made-up name>`. Ask TrueDep first:

```
npx truedep check expresss               # npm package
npx truedep check --pypi reqeusts        # Python package
npx truedep check react pypi:requests    # both at once
```

## Use it with Claude Code (automatic check before every install)

TrueDep can run as a Claude Code hook. Before Claude runs a command such as `npm install x`, `pip install x`,
`npx x` or `uv add x`, TrueDep checks those packages. If one is high risk (it does not exist, or it is a
suspicious lookalike of a popular package), the command is blocked and Claude is told why.

Install TrueDep once with `npm install -g truedep`, then add this to `.claude/settings.json` in your
project (or `~/.claude/settings.json` for all your projects):

```json
{
  "hooks": {
    "PreToolUse": [
      { "matcher": "Bash|PowerShell", "hooks": [{ "type": "command", "command": "truedep hook" }] }
    ]
  }
}
```

Commands that install nothing pass in a fraction of a second, without any network request.
If npm or PyPI cannot be reached, nothing is blocked.

## Use it in GitHub Actions

Add `.github/workflows/truedep.yml` to your repository:

```yaml
name: TrueDep
on: [pull_request]
permissions:
  contents: read
jobs:
  truedep:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: gabopalmacuevas-spec/truedep@v1   # placeholder until the repository is published
        with:
          fail-on: high
```

The report appears in the job summary, and the check fails when high-risk problems are found.

## What it reads and sends

- It **reads** `package.json`, `requirements.txt` and the text files in the folder.
  It skips `node_modules`, `.git`, virtual environments, lock files and binary files.
- It **sends only package names** to the public npm registry, PyPI and pypistats.org,
  to check that they exist and how often they are downloaded. Your code never leaves your computer.
- It never installs or runs any package.

## Limits (be honest with yourself)

- Private or company-internal packages show as "missing", because they are not on the public registries.
- The checks are warning signs, not proof. A new or unpopular package can be perfectly fine.
- Secret detection uses patterns. It can miss secrets and can flag test values. A clean result is not a guarantee.
- Python download counts come from pypistats.org, a free third-party service. If it is unavailable, those counts are treated as unknown, never as "low".

## Development

```
npm test                 # run the tests (no network needed)
npm run update-popular   # refresh the lists of popular package names in data/
```

## License

MIT

