import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { expect } from 'chai';
import { TestContext } from '@salesforce/core/testSetup';
import { stubSfCommandUx } from '@salesforce/sf-plugins-core';
import { FixedDeploy } from '../../../src/commands/fixed/deploy.js';

describe('fixed deploy', () => {
  const $$ = new TestContext();
  let tempDir: string;
  let classesDir: string;

  beforeEach(() => {
    stubSfCommandUx($$.SANDBOX);
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-fixed-deploy-test-'));
    classesDir = path.join(tempDir, 'force-app', 'main', 'default', 'classes');
    fs.mkdirSync(classesDir, { recursive: true });

    // Create sfdx-project.json
    fs.writeFileSync(
      path.join(tempDir, 'sfdx-project.json'),
      JSON.stringify({
        packageDirectories: [{ path: 'force-app', default: true }],
        namespace: '',
        sfdcLoginUrl: 'https://login.salesforce.com',
        sourceApiVersion: '58.0',
      })
    );
  });

  afterEach(() => {
    $$.restore();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('--dry-run', () => {
    it('should output the command without executing', async () => {
      // Create a manifest
      const manifestPath = path.join(tempDir, 'package.xml');
      fs.writeFileSync(
        manifestPath,
        `<?xml version="1.0" encoding="UTF-8"?>
<Package xmlns="http://soap.sforce.com/2006/04/metadata">
    <types>
        <members>AccountService</members>
        <name>ApexClass</name>
    </types>
    <version>58.0</version>
</Package>`
      );

      // Create source and test class
      fs.writeFileSync(path.join(classesDir, 'AccountService.cls'), 'public class AccountService {}');
      fs.writeFileSync(
        path.join(classesDir, 'AccountServiceTest.cls'),
        `@IsTest
public class AccountServiceTest {}`
      );

      // Change to temp directory
      const originalCwd = process.cwd();
      process.chdir(tempDir);

      try {
        const result = await FixedDeploy.run([
          '--manifest',
          manifestPath,
          '--target-org',
          'test@example.com',
          '--dry-run',
        ]);

        expect(result.dryRun).to.be.true;
        expect(result.success).to.be.true;
        expect(result.testClasses).to.include('AccountServiceTest');
        expect(result.command).to.include('sf project deploy start');
        expect(result.command).to.include('--test-level RunSpecifiedTests');
        expect(result.command).to.include('--tests AccountServiceTest');
      } finally {
        process.chdir(originalCwd);
      }
    });
  });

  describe('--no-auto-tests', () => {
    it('should skip test detection when disabled', async () => {
      const manifestPath = path.join(tempDir, 'package.xml');
      fs.writeFileSync(
        manifestPath,
        `<?xml version="1.0" encoding="UTF-8"?>
<Package xmlns="http://soap.sforce.com/2006/04/metadata">
    <types>
        <members>MyClass</members>
        <name>ApexClass</name>
    </types>
    <version>58.0</version>
</Package>`
      );

      fs.writeFileSync(path.join(classesDir, 'MyClass.cls'), 'public class MyClass {}');
      fs.writeFileSync(
        path.join(classesDir, 'MyClassTest.cls'),
        `@IsTest
public class MyClassTest {}`
      );

      const originalCwd = process.cwd();
      process.chdir(tempDir);

      try {
        const result = await FixedDeploy.run([
          '--manifest',
          manifestPath,
          '--target-org',
          'test@example.com',
          '--dry-run',
          '--no-auto-tests',
        ]);

        expect(result.testClasses).to.be.empty;
        expect(result.command).to.not.include('RunSpecifiedTests');
      } finally {
        process.chdir(originalCwd);
      }
    });
  });

  describe('test class detection', () => {
    it('should include test classes from manifest in test list', async () => {
      const manifestPath = path.join(tempDir, 'package.xml');
      fs.writeFileSync(
        manifestPath,
        `<?xml version="1.0" encoding="UTF-8"?>
<Package xmlns="http://soap.sforce.com/2006/04/metadata">
    <types>
        <members>AccountService</members>
        <members>AccountServiceTest</members>
        <name>ApexClass</name>
    </types>
    <version>58.0</version>
</Package>`
      );

      fs.writeFileSync(path.join(classesDir, 'AccountService.cls'), 'public class AccountService {}');
      fs.writeFileSync(
        path.join(classesDir, 'AccountServiceTest.cls'),
        `@IsTest
public class AccountServiceTest {}`
      );

      const originalCwd = process.cwd();
      process.chdir(tempDir);

      try {
        const result = await FixedDeploy.run([
          '--manifest',
          manifestPath,
          '--target-org',
          'test@example.com',
          '--dry-run',
        ]);

        expect(result.testClasses).to.include('AccountServiceTest');
        // Should not have duplicates
        expect(result.testClasses.filter((t) => t === 'AccountServiceTest')).to.have.lengthOf(1);
      } finally {
        process.chdir(originalCwd);
      }
    });
  });

  describe('flag passthrough', () => {
    it('should pass through standard flags', async () => {
      const manifestPath = path.join(tempDir, 'package.xml');
      fs.writeFileSync(
        manifestPath,
        `<?xml version="1.0" encoding="UTF-8"?>
<Package xmlns="http://soap.sforce.com/2006/04/metadata">
    <types>
        <members>MyClass</members>
        <name>ApexClass</name>
    </types>
    <version>58.0</version>
</Package>`
      );

      fs.writeFileSync(path.join(classesDir, 'MyClass.cls'), 'public class MyClass {}');

      const originalCwd = process.cwd();
      process.chdir(tempDir);

      try {
        const result = await FixedDeploy.run([
          '--manifest',
          manifestPath,
          '--target-org',
          'test@example.com',
          '--dry-run',
          '--no-auto-tests',
          '--wait',
          '60',
          '--verbose',
        ]);

        expect(result.command).to.include('--wait 60');
        expect(result.command).to.include('--verbose');
      } finally {
        process.chdir(originalCwd);
      }
    });
  });
});
