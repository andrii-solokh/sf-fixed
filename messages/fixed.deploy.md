# summary

Smart deploy with automatic test detection

# description

Deploys source to an org with automatic test class discovery.

This command enhances `sf project deploy start` by:

1. Detecting Apex classes from your deployment (manifest, source-dir, or single file)
2. Finding corresponding test classes using {ClassName}Test naming convention
3. Automatically adding -l RunSpecifiedTests and -t flags for discovered tests

All standard `sf project deploy start` flags are supported and passed through.

# examples

- Deploy with manifest - auto-detects tests from package.xml:

  <%= config.bin %> <%= command.id %> --manifest manifest/package.xml --target-org myOrg

- Deploy directory - scans for Apex classes and finds their tests:

  <%= config.bin %> <%= command.id %> --source-dir force-app/main/default/classes --target-org myOrg

- Dry run - shows the enhanced command without executing:

  <%= config.bin %> <%= command.id %> --manifest package.xml --target-org myOrg --dry-run

- Disable auto-test detection (pure passthrough mode):

  <%= config.bin %> <%= command.id %> --manifest package.xml --target-org myOrg --no-auto-tests

# flags.manifest.summary

Path to the package.xml manifest file

# flags.source-dir.summary

Path to source directory or single Apex class file

# flags.target-org.summary

Login username or alias for the target org

# flags.auto-tests.summary

Automatically detect and include test classes

# flags.dry-run.summary

Show the generated command without executing

# flags.test-level.summary

Deployment Apex testing level (overrides auto-detection if specified)

# flags.tests.summary

Apex test classes to run (added to auto-detected tests)

# flags.wait.summary

Number of minutes to wait for the command to complete

# flags.verbose.summary

Emit additional command output to stdout

# info.dryRun

[DRY RUN] Would execute:

# info.noTestsFound

No test classes found for the deployment

# info.testsFound

Found %d test class(es): %s

# info.deploying

Deploying with auto-detected tests...

# error.noSource

No deployment source specified. Use --manifest or --source-dir

# error.manifestNotFound

Manifest file not found: %s

# error.sourceNotFound

Source path not found: %s
