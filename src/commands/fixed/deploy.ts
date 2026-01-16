import * as fs from 'node:fs';
import * as path from 'node:path';
import { execSync } from 'node:child_process';
import { SfCommand, Flags } from '@salesforce/sf-plugins-core';
import { Messages } from '@salesforce/core';
import { extractClasses, combineClassNames, type ExtractionResult } from '../../utils/class-extractor.js';
import { findTestsForClasses } from '../../utils/test-finder.js';

Messages.importMessagesDirectoryFromMetaUrl(import.meta.url);
const messages = Messages.loadMessages('sf-fixed', 'fixed.deploy');

export type FixedDeployResult = {
  success: boolean;
  command: string;
  testClasses: string[];
  dryRun: boolean;
};

export class FixedDeploy extends SfCommand<FixedDeployResult> {
  public static readonly summary = messages.getMessage('summary');
  public static readonly description = messages.getMessage('description');
  public static readonly examples = messages.getMessages('examples');

  public static readonly flags = {
    // Source specification flags
    manifest: Flags.file({
      char: 'x',
      summary: messages.getMessage('flags.manifest.summary'),
      exists: true,
    }),
    'source-dir': Flags.string({
      char: 'd',
      summary: messages.getMessage('flags.source-dir.summary'),
      multiple: true,
    }),

    // Target org
    'target-org': Flags.requiredOrg({
      char: 'o',
      summary: messages.getMessage('flags.target-org.summary'),
    }),

    // Custom flags for this command
    'auto-tests': Flags.boolean({
      summary: messages.getMessage('flags.auto-tests.summary'),
      default: true,
      allowNo: true,
    }),
    'dry-run': Flags.boolean({
      summary: messages.getMessage('flags.dry-run.summary'),
      default: false,
    }),

    // Passthrough flags for sf project deploy start
    'test-level': Flags.string({
      char: 'l',
      summary: messages.getMessage('flags.test-level.summary'),
      options: ['NoTestRun', 'RunSpecifiedTests', 'RunLocalTests', 'RunAllTestsInOrg'],
    }),
    tests: Flags.string({
      char: 't',
      summary: messages.getMessage('flags.tests.summary'),
      multiple: true,
    }),
    wait: Flags.integer({
      char: 'w',
      summary: messages.getMessage('flags.wait.summary'),
      default: 33,
    }),
    verbose: Flags.boolean({
      summary: messages.getMessage('flags.verbose.summary'),
      default: false,
    }),

    // Additional common flags to pass through
    async: Flags.boolean({
      summary: 'Run the command asynchronously',
      default: false,
    }),
    'ignore-conflicts': Flags.boolean({
      summary: 'Ignore conflicts and deploy',
      default: false,
    }),
    'ignore-errors': Flags.boolean({
      summary: 'Ignore deploy errors and continue',
      default: false,
    }),
    'ignore-warnings': Flags.boolean({
      summary: 'Ignore warnings and continue',
      default: false,
    }),
    'single-package': Flags.boolean({
      summary: 'Indicates source is a single package',
      default: false,
    }),
    'api-version': Flags.orgApiVersion({
      summary: 'Target API version for the deploy',
    }),
    metadata: Flags.string({
      char: 'm',
      summary: 'Metadata component names to deploy',
      multiple: true,
    }),
  };

  public async run(): Promise<FixedDeployResult> {
    const { flags } = await this.parse(FixedDeploy);

    // Determine the project root (where sfdx-project.json is)
    const projectRoot = this.findProjectRoot();

    // Get class names from the deployment source
    const classNames = await this.extractClassNames(flags, projectRoot);

    // Find test classes
    let testClasses: string[] = flags.tests ?? [];
    let autoDetectedTests: string[] = [];

    if (flags['auto-tests'] && classNames.length > 0) {
      const testResult = await findTestsForClasses(classNames, projectRoot);
      autoDetectedTests = testResult.testClasses;

      // Log warnings
      for (const warning of testResult.warnings) {
        this.warn(warning);
      }

      // Combine user-specified tests with auto-detected ones
      testClasses = [...new Set([...testClasses, ...autoDetectedTests])].sort();
    }

    // Build the command
    const command = this.buildCommand(flags, testClasses);

    // Log test discovery results
    if (autoDetectedTests.length > 0) {
      this.log(messages.getMessage('info.testsFound', [autoDetectedTests.length, autoDetectedTests.join(', ')]));
    } else if (flags['auto-tests'] && classNames.length > 0) {
      this.log(messages.getMessage('info.noTestsFound'));
    }

    // Handle dry run
    if (flags['dry-run']) {
      this.log(messages.getMessage('info.dryRun'));
      this.log(command);
      return {
        success: true,
        command,
        testClasses,
        dryRun: true,
      };
    }

    // Execute the command
    this.log(messages.getMessage('info.deploying'));
    this.log(`Executing: ${command}`);

    try {
      execSync(command, { stdio: 'inherit', cwd: projectRoot });
      return {
        success: true,
        command,
        testClasses,
        dryRun: false,
      };
    } catch (error) {
      // The error is thrown by execSync but the output is already shown via stdio: 'inherit'
      return {
        success: false,
        command,
        testClasses,
        dryRun: false,
      };
    }
  }

  // eslint-disable-next-line class-methods-use-this
  private findProjectRoot(): string {
    let currentDir = process.cwd();

    while (currentDir !== path.dirname(currentDir)) {
      if (fs.existsSync(path.join(currentDir, 'sfdx-project.json'))) {
        return currentDir;
      }
      currentDir = path.dirname(currentDir);
    }

    // Fall back to current directory
    return process.cwd();
  }

  private async extractClassNames(flags: Record<string, unknown>, projectRoot: string): Promise<string[]> {
    const extractionPromises: Array<Promise<ExtractionResult>> = [];
    const missingPaths: string[] = [];

    // Extract from manifest
    if (flags.manifest && typeof flags.manifest === 'string') {
      const manifestPath = path.isAbsolute(flags.manifest) ? flags.manifest : path.join(projectRoot, flags.manifest);
      extractionPromises.push(extractClasses(manifestPath));
    }

    // Extract from source directories
    const sourceDirs = flags['source-dir'] as string[] | undefined;
    if (sourceDirs && sourceDirs.length > 0) {
      for (const sourceDir of sourceDirs) {
        const fullPath = path.isAbsolute(sourceDir) ? sourceDir : path.join(projectRoot, sourceDir);
        if (fs.existsSync(fullPath)) {
          extractionPromises.push(extractClasses(fullPath));
        } else {
          missingPaths.push(sourceDir);
        }
      }
    }

    // Warn about missing paths
    for (const missingPath of missingPaths) {
      this.warn(`Source path not found: ${missingPath}`);
    }

    const results = await Promise.all(extractionPromises);
    return combineClassNames(results);
  }

  // eslint-disable-next-line class-methods-use-this
  private buildCommand(flags: Record<string, unknown>, testClasses: string[]): string {
    const args: string[] = ['sf', 'project', 'deploy', 'start'];

    // Add manifest flag
    if (flags.manifest) {
      args.push('--manifest', String(flags.manifest));
    }

    // Add source-dir flags
    const sourceDirs = flags['source-dir'] as string[] | undefined;
    if (sourceDirs) {
      for (const dir of sourceDirs) {
        args.push('--source-dir', dir);
      }
    }

    // Add metadata flags
    const metadata = flags.metadata as string[] | undefined;
    if (metadata) {
      for (const m of metadata) {
        args.push('--metadata', m);
      }
    }

    // Add target org
    if (flags['target-org']) {
      const org = flags['target-org'] as { getUsername: () => string | undefined };
      const username = org.getUsername?.();
      if (username) {
        args.push('--target-org', username);
      }
    }

    // Add test level and tests
    if (testClasses.length > 0) {
      // Only add test level if not already specified and we have tests
      if (!flags['test-level']) {
        args.push('--test-level', 'RunSpecifiedTests');
      } else {
        args.push('--test-level', String(flags['test-level']));
      }

      // Add each test class
      for (const testClass of testClasses) {
        args.push('--tests', testClass);
      }
    } else if (flags['test-level']) {
      args.push('--test-level', String(flags['test-level']));
    }

    // Add wait
    if (flags.wait !== undefined) {
      args.push('--wait', String(flags.wait));
    }

    // Add boolean flags
    if (flags.verbose) {
      args.push('--verbose');
    }
    if (flags.async) {
      args.push('--async');
    }
    if (flags['ignore-conflicts']) {
      args.push('--ignore-conflicts');
    }
    if (flags['ignore-errors']) {
      args.push('--ignore-errors');
    }
    if (flags['ignore-warnings']) {
      args.push('--ignore-warnings');
    }
    if (flags['single-package']) {
      args.push('--single-package');
    }

    // Add API version
    if (flags['api-version']) {
      args.push('--api-version', String(flags['api-version']));
    }

    return args.join(' ');
  }
}
