# Build the project
build:
    pnpm run build

# Build in watch mode
dev:
    pnpm run dev

# Run the CLI (pass args after --)
run *args:
    node dist/cli/index.js {{args}}

# Install dependencies
install:
    pnpm install

# Clean build output
clean:
    rm -rf dist

# Rebuild from scratch
rebuild: clean build

# Install globally via pnpm
link: build
    pnpm link --global

# Uninstall global link
unlink:
    pnpm unlink --global

# Run tests
test:
    pnpm test

# Run tests in watch mode
test-watch:
    node --import ./test/ts-loader.mjs --test --watch test/*.test.ts

# Demo: compare test fixtures
demo:
    node dist/cli/index.js test/fixtures/diverse-before.md test/fixtures/diverse-after.md

# Quality over a markdown corpus (rebuilds dist first).
# No args → test/fixtures. Git examples:
#   just check-corpus --git ~/Code/culturecraft-book-gen HEAD~1 src/guilds/chapters
#   just check-corpus --git ~/Code/culturecraft-book-gen --merge-base main --to-worktree src/guilds/chapters
#   just check-corpus --against /path/to/old/dist/index.js --git ~/Code/culturecraft-book-gen HEAD~1 src/guilds/chapters
check-corpus *args:
    pnpm run build
    node scripts/check-corpus.mjs {{args}}
