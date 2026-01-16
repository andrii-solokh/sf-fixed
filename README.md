# SF Fixed - SF CLI with Missing Functionality Fixed

SF CLI but with the missing functionality you've always wanted.

## Features

### `sf fixed deploy` - Smart Deploy with Auto Test Detection

Deploys source to an org with automatic test class discovery:

1. **Detects Apex classes** from multiple input modes:

   - `--manifest path/to/package.xml` - parses XML for ApexClass members
   - `--source-dir path/to/classes/` - scans directory for `.cls` files
   - Single file path - detects if it's an Apex class

2. **Finds corresponding test classes** using `{ClassName}Test` naming convention with `@IsTest` annotation validation

3. **Automatically adds test flags**:

   - `-l RunSpecifiedTests` if not already provided
   - `-t TestClass1 -t TestClass2 ...` for all discovered tests

4. **Passes through** all standard `sf project deploy start` flags

## Installation

### From npm (after publishing)

```bash
sf plugins install sf-fixed
```

### Local Development

```bash
# Clone or navigate to the repository
cd sf-fixed

# Install dependencies
npm install

# Build the plugin
npm run build

# Link the plugin locally
sf plugins link .
```

## Usage

### Basic Examples

```bash
# Deploy with manifest - auto-detects tests from package.xml
sf fixed deploy --manifest manifest/package.xml --target-org myOrg

# Deploy directory - scans for Apex classes and finds their tests
sf fixed deploy --source-dir force-app/main/default/classes --target-org myOrg

# Deploy single Apex class - finds its test
sf fixed deploy --source-dir force-app/main/default/classes/MyController.cls --target-org myOrg

# Dry run - shows the enhanced command without executing
sf fixed deploy --manifest package.xml --target-org myOrg --dry-run

# Disable auto-test detection (pure passthrough mode)
sf fixed deploy --manifest package.xml --target-org myOrg --no-auto-tests

# All standard sf deploy flags pass through
sf fixed deploy --manifest package.xml --target-org myOrg --wait 30 --verbose
```

### Flags

| Flag           | Alias | Description                                                                                     |
| -------------- | ----- | ----------------------------------------------------------------------------------------------- |
| `--manifest`   | `-x`  | Path to the package.xml manifest file                                                           |
| `--source-dir` | `-d`  | Path to source directory or single Apex class file (can be specified multiple times)            |
| `--target-org` | `-o`  | Login username or alias for the target org                                                      |
| `--auto-tests` |       | Automatically detect and include test classes (default: true, use `--no-auto-tests` to disable) |
| `--dry-run`    |       | Show the generated command without executing                                                    |
| `--test-level` | `-l`  | Deployment Apex testing level (overrides auto-detection if specified)                           |
| `--tests`      | `-t`  | Additional Apex test classes to run (added to auto-detected tests)                              |
| `--wait`       | `-w`  | Number of minutes to wait for the command to complete (default: 33)                             |
| `--verbose`    |       | Emit additional command output to stdout                                                        |

All additional `sf project deploy start` flags are supported and passed through.

## How Test Detection Works

```mermaid
flowchart TD
    CLASS[Apex class from deployment]
    CHECK{Has @IsTest annotation?}
    TEST[Add to test list]
    SOURCE[Source class]
    SEARCH["Find {ClassName}Test"]
    FOUND{Test file exists?}
    VERIFY{Has @IsTest?}
    ADD[Add to test list]
    WARN[Log warning: no test found]

    CLASS --> CHECK
    CHECK -->|Yes| TEST
    CHECK -->|No| SOURCE
    SOURCE --> SEARCH
    SEARCH --> FOUND
    FOUND -->|Yes| VERIFY
    FOUND -->|No| WARN
    VERIFY -->|Yes| ADD
    VERIFY -->|No| WARN
```

### Example Workflow

1. You run:

   ```bash
   sf fixed deploy --manifest package.xml --target-org myOrg
   ```

2. Plugin parses `package.xml` and finds:

   - `AccountService`
   - `ContactService`
   - `AccountServiceTest` (already a test)

3. Plugin searches for tests:

   - `AccountService` → finds `AccountServiceTest` with `@IsTest` ✓
   - `ContactService` → finds `ContactServiceTest` with `@IsTest` ✓
   - `AccountServiceTest` → already a test ✓

4. Plugin executes:
   ```bash
   sf project deploy start --manifest package.xml --target-org myOrg \
     -l RunSpecifiedTests \
     -t AccountServiceTest \
     -t ContactServiceTest
   ```

## Development

### Project Structure

```
sf-fixed/
├── package.json           # oclif plugin config
├── tsconfig.json
├── src/
│   ├── commands/
│   │   └── fixed/
│   │       └── deploy.ts  # Smart deploy command
│   └── utils/
│       ├── class-extractor.ts   # Extract classes from manifest/dir/file
│       └── test-finder.ts       # Find and validate tests
├── messages/
│   └── fixed.deploy.md    # Help text
├── README.md
└── test/
    ├── utils/
    │   ├── class-extractor.test.ts
    │   └── test-finder.test.ts
    └── commands/
        └── fixed/
            └── deploy.test.ts
```

### Scripts

```bash
# Build the plugin
npm run build

# Run tests
npm test

# Run only tests (skip linting)
npm run test:only

# Lint the code
npm run lint

# Clean build artifacts
npm run clean
```

### Running Tests

```bash
# Run all tests
npm test

# Run specific test file
npx mocha test/utils/class-extractor.test.ts

# Run tests with coverage
npx nyc mocha "test/**/*.test.ts"
```

## Future Commands

The `fixed` namespace is designed to grow with more commands:

- `sf fixed validate` - Validate manifest completeness before deploy
- `sf fixed generate manifest` - Generate package.xml from git diff or changed files
- `sf fixed analyze coverage` - Analyze code coverage gaps
- `sf fixed clean` - Clean up deployment artifacts

## License

BSD-3-Clause
