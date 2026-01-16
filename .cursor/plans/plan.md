---
name: SF Evo CLI Plugin
overview: Create a personal SF CLI plugin toolkit (`sf evo`) starting with a smart deploy command that auto-detects and includes required test classes.
todos:
  - id: scaffold
    content: Scaffold new SF CLI plugin (sf-evo) using `sf dev generate plugin`
    status: pending
  - id: class-extractor
    content: Implement class extractor (supports manifest, source-dir, and single file modes)
    status: pending
  - id: test-finder
    content: Implement test finder with @IsTest annotation detection
    status: pending
  - id: command
    content: Implement main evo:deploy command with flag passthrough
    status: pending
  - id: tests
    content: Add unit tests for parser and finder utilities
    status: pending
  - id: docs
    content: Write README with installation and usage instructions
    status: pending
---

# SF Evo - Personal SF CLI Toolkit

## Overview

Build a personal, extensible SF CLI plugin (`sf evo`) that enhances the Salesforce developer experience.

**First command: `sf evo deploy`** - A command enhancer that:

1. Detects Apex classes from multiple input modes:

   - `--manifest path/to/package.xml` - parses XML for ApexClass members
   - `--source-dir path/to/classes/` - scans directory for `.cls` files
   - Single file path - detects if it's an Apex class

2. Finds corresponding test classes (using `{ClassName}Test` naming + `@IsTest` annotation validation)
3. Automatically adds `-l RunSpecifiedTests` if not already provided
4. Automatically adds `-t TestClass1 -t TestClass2 ...` for all discovered tests
5. Passes through to `sf project deploy start` with the enhanced flags

**Core value:** No more manually figuring out which tests to include - the plugin discovers them automatically, regardless of deployment mode.

**Future extensibility:** The `evo` namespace can grow with more commands.

## Architecture

```mermaid
flowchart TD
    subgraph input [Input Modes]
        MANIFEST["--manifest package.xml"]
        SRCDIR["--source-dir path/to/classes/"]
        SINGLE["Single .cls file"]
    end

    subgraph plugin [Plugin Logic]
        DETECT[Detect input mode]
        EXTRACT[Extract Apex class names]
        FIND["Find tests: {ClassName}Test with @IsTest"]
        BUILD["Add: -l RunSpecifiedTests -t Test1 -t Test2"]
    end

    subgraph output [Output]
        EXEC["sf project deploy start ... -l RunSpecifiedTests -t Test1 -t Test2"]
    end

    MANIFEST --> DETECT
    SRCDIR --> DETECT
    SINGLE --> DETECT
    DETECT --> EXTRACT
    EXTRACT --> FIND
    FIND --> BUILD
    BUILD --> EXEC
```

## Test Detection Logic

```mermaid
flowchart TD
    CLASS[ApexClass from manifest]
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

## Project Structure

```
sf-evo/
├── package.json           # oclif plugin config
├── tsconfig.json
├── src/
│   ├── commands/
│   │   └── evo/
│   │       └── deploy.ts  # Smart deploy command
│   └── utils/
│       ├── class-extractor.ts   # Extract classes from manifest/dir/file
│       └── test-finder.ts       # Find and validate tests
├── messages/
│   └── evo.deploy.md      # Help text
├── README.md
└── test/
    └── commands/
        └── evo/
            └── deploy.test.ts
```

## Key Implementation Details

### 1. Command Definition (`src/commands/evo/deploy.ts`)

The command will:

- Inherit/proxy all flags from `sf project deploy start`
- Add custom flag `--auto-tests` (default: true) to enable/disable auto-detection
- Add `--dry-run` flag to show the generated command without executing

### 2. Class Extractor (`src/utils/class-extractor.ts`)

Detects input mode and extracts Apex class names:

- **Manifest mode:** Parse XML, extract `<members>` where `<name>` is `ApexClass`
- **Directory mode:** Glob for `*.cls` files, extract class names from filenames
- **Single file mode:** Extract class name from the file path

Returns list of class names to find tests for.

### 3. Test Finder (`src/utils/test-finder.ts`)

For each class name:

1. Find the `.cls` file in the project (using glob)
2. Read first ~50 lines and check for `@IsTest` or `@isTest` annotation
3. If it's a test → add to test list
4. If it's source → look for `{ClassName}Test.cls`, verify it has `@IsTest`

### 4. Command Enhancement

The plugin enhances the user's command by adding test flags:

```bash
# User runs:
sf evo deploy --manifest package.xml --target-org myOrg

# Plugin executes:
sf project deploy start --manifest package.xml --target-org myOrg \
  -l RunSpecifiedTests \
  -t AccountsSelectorTest \
  -t CreateGroupControllerTest \
  -t ExamNetSchoolTest
```

**Key behaviors:**

- Adds `-l RunSpecifiedTests` automatically (unless user already specified a test level)
- Adds `-t TestClass` for each discovered test class
- All other user-provided flags pass through unchanged

## Usage Examples

```bash
# Deploy with manifest - auto-detects tests from package.xml
sf evo deploy --manifest manifest/package.xml --target-org myOrg

# Deploy directory - scans for Apex classes and finds their tests
sf evo deploy --source-dir src/core-crm/main/default/classes --target-org myOrg

# Deploy single Apex class - finds its test
sf evo deploy --source-dir src/classes/MyController.cls --target-org myOrg

# Dry run - shows the enhanced command without executing
sf evo deploy --manifest package.xml --target-org myOrg --dry-run

# Disable auto-test detection (pure passthrough mode)
sf evo deploy --manifest package.xml --target-org myOrg --auto-tests=false

# All standard sf deploy flags pass through
sf evo deploy --manifest package.xml --target-org myOrg --wait 30 --verbose
```

## Dependencies

- `@salesforce/sf-plugins-core` - SF CLI plugin framework
- `@oclif/core` - CLI framework
- `fast-xml-parser` - XML parsing
- `glob` - File searching

## Installation

```bash
# From npm (after publishing)
sf plugins install sf-evo

# Or link locally during development
cd sf-evo
npm link
sf plugins link .
```

## Verification Checklist

### 1. Plugin Installation

- [ ] `sf plugins link .` completes without errors
- [ ] `sf evo --help` shows the deploy command
- [ ] `sf evo deploy --help` shows all flags (including custom ones)

### 2. Manifest Mode

- [ ] Create test `package.xml` with known Apex classes
- [ ] Run `sf evo deploy --manifest test.xml --target-org testOrg --dry-run`
- [ ] Verify output includes `-l RunSpecifiedTests`
- [ ] Verify output includes `-t {ClassName}Test` for each class with a test

### 3. Directory Mode

- [ ] Run `sf evo deploy --source-dir path/to/classes --target-org testOrg --dry-run`
- [ ] Verify it finds `.cls` files in directory
- [ ] Verify it discovers corresponding test classes

### 4. Single File Mode

- [ ] Run `sf evo deploy --source-dir path/to/MyClass.cls --target-org testOrg --dry-run`
- [ ] Verify it finds `MyClassTest` if it exists

### 5. Test Detection

- [ ] Verify only files with `@IsTest` annotation are added as tests
- [ ] Verify warning is logged when no test found for a source class
- [ ] Verify test classes in manifest are included in test list

### 6. Flag Passthrough

- [ ] Verify `--auto-tests=false` skips test detection
- [ ] Verify custom flags (--wait, --verbose) pass through to sf deploy

### 7. Unit Tests

- [ ] All unit tests pass (`npm test`)
- [ ] Class extractor tests cover all three input modes
- [ ] Test finder tests verify `@IsTest` detection

## Future Commands (extensibility ideas)

- `sf evo validate` - Validate manifest completeness before deploy
- `sf evo generate manifest` - Generate package.xml from git diff or changed files
- `sf evo analyze coverage` - Analyze code coverage gaps
- `sf evo clean` - Clean up deployment artifacts
