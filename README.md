# Onboarding AI App

Employee onboarding app: a React front end and a Node.js/Express API, built story by story by
the iLink dev agent and reviewed by humans.

## Run it

```bash
nvm use            # Node 22
npm install
npm run dev:api    # http://localhost:3001
npm run dev:web    # http://localhost:5173
```

## Check it

```bash
npm run check      # typecheck, tests and build for both apps
```

## How work gets done

1. Open an issue with the **Story** template (it applies the `story` label).
2. The iLink dev agent picks it up, implements it on a branch and opens a pull request.
3. A human reviews and merges.

See `CLAUDE.md` for conventions the agent (and everyone else) follows.
