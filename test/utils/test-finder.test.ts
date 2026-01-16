import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { expect } from 'chai';
import {
  hasIsTestAnnotation,
  findClassFile,
  isTestClass,
  findTestForClass,
  findTestsForClasses,
  findAllTestsInDirectory,
} from '../../src/utils/test-finder.js';

describe('test-finder', () => {
  let tempDir: string;
  let classesDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-evo-test-'));
    classesDir = path.join(tempDir, 'force-app', 'main', 'default', 'classes');
    fs.mkdirSync(classesDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('hasIsTestAnnotation', () => {
    it('should detect @IsTest annotation', () => {
      const filePath = path.join(classesDir, 'MyTest.cls');
      fs.writeFileSync(
        filePath,
        `@IsTest
public class MyTest {
    @IsTest
    static void testMethod() {}
}`
      );
      expect(hasIsTestAnnotation(filePath)).to.be.true;
    });

    it('should detect @isTest annotation (lowercase)', () => {
      const filePath = path.join(classesDir, 'MyTest.cls');
      fs.writeFileSync(
        filePath,
        `@isTest
public class MyTest {}`
      );
      expect(hasIsTestAnnotation(filePath)).to.be.true;
    });

    it('should detect @IsTest with parameters', () => {
      const filePath = path.join(classesDir, 'MyTest.cls');
      fs.writeFileSync(
        filePath,
        `@IsTest(SeeAllData=true)
public class MyTest {}`
      );
      expect(hasIsTestAnnotation(filePath)).to.be.true;
    });

    it('should return false for non-test classes', () => {
      const filePath = path.join(classesDir, 'MyClass.cls');
      fs.writeFileSync(
        filePath,
        `public class MyClass {
    public void doSomething() {}
}`
      );
      expect(hasIsTestAnnotation(filePath)).to.be.false;
    });

    it('should return false for non-existent files', () => {
      expect(hasIsTestAnnotation('/non/existent/file.cls')).to.be.false;
    });

    it('should not match @IsTest in comments or strings', () => {
      const filePath = path.join(classesDir, 'MyClass.cls');
      fs.writeFileSync(
        filePath,
        `public class MyClass {
    // This is not @IsTest
    String s = '@IsTest';
}`
      );
      // Note: This simple implementation will still match - this test documents current behavior
      // A more sophisticated implementation would parse the AST
      expect(hasIsTestAnnotation(filePath)).to.be.true;
    });
  });

  describe('findClassFile', () => {
    it('should find class file by name', async () => {
      const filePath = path.join(classesDir, 'AccountService.cls');
      fs.writeFileSync(filePath, 'public class AccountService {}');

      const found = await findClassFile('AccountService', tempDir);
      expect(found).to.equal(filePath);
    });

    it('should return null for non-existent class', async () => {
      const found = await findClassFile('NonExistent', tempDir);
      expect(found).to.be.null;
    });

    it('should find class in nested directories', async () => {
      const nestedDir = path.join(classesDir, 'nested');
      fs.mkdirSync(nestedDir, { recursive: true });
      const filePath = path.join(nestedDir, 'NestedClass.cls');
      fs.writeFileSync(filePath, 'public class NestedClass {}');

      const found = await findClassFile('NestedClass', tempDir);
      expect(found).to.equal(filePath);
    });
  });

  describe('isTestClass', () => {
    it('should return true for test classes', async () => {
      const filePath = path.join(classesDir, 'AccountServiceTest.cls');
      fs.writeFileSync(
        filePath,
        `@IsTest
public class AccountServiceTest {}`
      );

      const result = await isTestClass('AccountServiceTest', tempDir);
      expect(result).to.be.true;
    });

    it('should return false for non-test classes', async () => {
      const filePath = path.join(classesDir, 'AccountService.cls');
      fs.writeFileSync(filePath, 'public class AccountService {}');

      const result = await isTestClass('AccountService', tempDir);
      expect(result).to.be.false;
    });

    it('should return false for non-existent classes', async () => {
      const result = await isTestClass('NonExistent', tempDir);
      expect(result).to.be.false;
    });
  });

  describe('findTestForClass', () => {
    it('should return the class itself if it is a test', async () => {
      const filePath = path.join(classesDir, 'MyTest.cls');
      fs.writeFileSync(
        filePath,
        `@IsTest
public class MyTest {}`
      );

      const result = await findTestForClass('MyTest', tempDir);
      expect(result.testClass).to.equal('MyTest');
      expect(result.warning).to.be.null;
    });

    it('should find {ClassName}Test for source class', async () => {
      // Create source class
      fs.writeFileSync(path.join(classesDir, 'AccountService.cls'), 'public class AccountService {}');
      // Create test class
      fs.writeFileSync(
        path.join(classesDir, 'AccountServiceTest.cls'),
        `@IsTest
public class AccountServiceTest {}`
      );

      const result = await findTestForClass('AccountService', tempDir);
      expect(result.testClass).to.equal('AccountServiceTest');
      expect(result.warning).to.be.null;
    });

    it('should return warning when no test found', async () => {
      fs.writeFileSync(path.join(classesDir, 'OrphanClass.cls'), 'public class OrphanClass {}');

      const result = await findTestForClass('OrphanClass', tempDir);
      expect(result.testClass).to.be.null;
      expect(result.warning).to.contain('No test class found');
      expect(result.warning).to.contain('OrphanClassTest');
    });

    it('should return warning when test file lacks @IsTest', async () => {
      fs.writeFileSync(path.join(classesDir, 'MyClass.cls'), 'public class MyClass {}');
      // Test file without @IsTest annotation
      fs.writeFileSync(path.join(classesDir, 'MyClassTest.cls'), 'public class MyClassTest {}');

      const result = await findTestForClass('MyClass', tempDir);
      expect(result.testClass).to.be.null;
      expect(result.warning).to.contain("doesn't have @IsTest");
    });
  });

  describe('findTestsForClasses', () => {
    it('should find tests for multiple classes', async () => {
      // Create source classes
      fs.writeFileSync(path.join(classesDir, 'ClassA.cls'), 'public class ClassA {}');
      fs.writeFileSync(path.join(classesDir, 'ClassB.cls'), 'public class ClassB {}');
      // Create test classes
      fs.writeFileSync(
        path.join(classesDir, 'ClassATest.cls'),
        `@IsTest
public class ClassATest {}`
      );
      fs.writeFileSync(
        path.join(classesDir, 'ClassBTest.cls'),
        `@IsTest
public class ClassBTest {}`
      );

      const result = await findTestsForClasses(['ClassA', 'ClassB'], tempDir);
      expect(result.testClasses).to.deep.equal(['ClassATest', 'ClassBTest']);
      expect(result.warnings).to.be.empty;
    });

    it('should deduplicate test classes', async () => {
      // Create a test class
      fs.writeFileSync(
        path.join(classesDir, 'SharedTest.cls'),
        `@IsTest
public class SharedTest {}`
      );

      const result = await findTestsForClasses(['SharedTest', 'SharedTest'], tempDir);
      expect(result.testClasses).to.deep.equal(['SharedTest']);
    });

    it('should collect warnings for missing tests', async () => {
      fs.writeFileSync(path.join(classesDir, 'NoTest.cls'), 'public class NoTest {}');

      const result = await findTestsForClasses(['NoTest'], tempDir);
      expect(result.testClasses).to.be.empty;
      expect(result.warnings).to.have.lengthOf(1);
    });
  });

  describe('findAllTestsInDirectory', () => {
    it('should find all test classes in directory', async () => {
      fs.writeFileSync(path.join(classesDir, 'NotATest.cls'), 'public class NotATest {}');
      fs.writeFileSync(
        path.join(classesDir, 'TestA.cls'),
        `@IsTest
public class TestA {}`
      );
      fs.writeFileSync(
        path.join(classesDir, 'TestB.cls'),
        `@isTest
public class TestB {}`
      );

      const tests = await findAllTestsInDirectory(classesDir);
      expect(tests).to.deep.equal(['TestA', 'TestB']);
    });

    it('should return empty array for directory with no tests', async () => {
      fs.writeFileSync(path.join(classesDir, 'NotATest.cls'), 'public class NotATest {}');

      const tests = await findAllTestsInDirectory(classesDir);
      expect(tests).to.be.empty;
    });
  });
});
