import * as fs from 'node:fs';
import * as path from 'node:path';
import { glob } from 'glob';

export interface TestFinderResult {
  testClasses: string[];
  warnings: string[];
}

export interface TestClassInfo {
  className: string;
  filePath: string;
  isTest: boolean;
}

/**
 * Checks if a file contains the @IsTest annotation
 * Reads only the first ~50 lines for performance
 */
export function hasIsTestAnnotation(filePath: string): boolean {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    // Read first portion of file (up to ~50 lines worth)
    const firstPortion = content.slice(0, 3000);

    // Check for @IsTest annotation (case-insensitive)
    // Can be @IsTest, @isTest, @ISTEST, etc.
    // Can also be @IsTest(SeeAllData=true) or similar
    const isTestRegex = /@istest\b/i;
    return isTestRegex.test(firstPortion);
  } catch {
    return false;
  }
}

/**
 * Finds a class file in the project by class name
 */
export async function findClassFile(className: string, projectRoot: string): Promise<string | null> {
  const pattern = `**/${className}.cls`;
  const files = await glob(pattern, {
    cwd: projectRoot,
    nodir: true,
    ignore: ['**/node_modules/**', '**/.sfdx/**', '**/.sf/**'],
  });

  if (files.length === 0) {
    return null;
  }

  // Return the first match (there should typically be only one)
  return path.join(projectRoot, files[0]);
}

/**
 * Determines if a class is a test class based on file content
 */
export async function isTestClass(className: string, projectRoot: string): Promise<boolean> {
  const filePath = await findClassFile(className, projectRoot);
  if (!filePath) {
    return false;
  }

  return hasIsTestAnnotation(filePath);
}

/**
 * Finds the corresponding test class for a source class
 * Convention: {ClassName}Test
 */
export async function findTestForClass(
  className: string,
  projectRoot: string
): Promise<{ testClass: string | null; warning: string | null }> {
  // First check if the class itself is a test
  const classIsTest = await isTestClass(className, projectRoot);
  if (classIsTest) {
    return { testClass: className, warning: null };
  }

  // Look for {ClassName}Test
  const testClassName = `${className}Test`;
  const testFilePath = await findClassFile(testClassName, projectRoot);

  if (!testFilePath) {
    return {
      testClass: null,
      warning: `No test class found for ${className} (expected: ${testClassName})`,
    };
  }

  // Verify the test file has @IsTest annotation
  if (!hasIsTestAnnotation(testFilePath)) {
    return {
      testClass: null,
      warning: `Found ${testClassName} but it doesn't have @IsTest annotation`,
    };
  }

  return { testClass: testClassName, warning: null };
}

/**
 * Finds test classes for a list of class names
 */
export async function findTestsForClasses(classNames: string[], projectRoot: string): Promise<TestFinderResult> {
  const results = await Promise.all(classNames.map((className) => findTestForClass(className, projectRoot)));

  const testClasses = new Set<string>();
  const warnings: string[] = [];

  for (const result of results) {
    if (result.testClass) {
      testClasses.add(result.testClass);
    }

    if (result.warning) {
      warnings.push(result.warning);
    }
  }

  return {
    testClasses: [...testClasses].sort(),
    warnings,
  };
}

/**
 * Gets all test classes in a directory
 */
export async function findAllTestsInDirectory(dirPath: string): Promise<string[]> {
  const pattern = path.join(dirPath, '**/*.cls').replace(/\\/g, '/');
  const files = await glob(pattern, { nodir: true });

  const testClasses: string[] = [];

  for (const file of files) {
    if (hasIsTestAnnotation(file)) {
      const className = path.basename(file, '.cls');
      testClasses.push(className);
    }
  }

  return testClasses.sort();
}
