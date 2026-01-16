import * as fs from 'node:fs';
import * as path from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import { glob } from 'glob';

export type InputMode = 'manifest' | 'directory' | 'single-file';

export interface ExtractionResult {
  mode: InputMode;
  classNames: string[];
  sourcePath: string;
}

/**
 * Detects the input mode based on the provided path
 */
export function detectInputMode(inputPath: string): InputMode {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Path does not exist: ${inputPath}`);
  }

  const stats = fs.statSync(inputPath);

  if (stats.isDirectory()) {
    return 'directory';
  }

  if (inputPath.endsWith('.xml') || inputPath.endsWith('package.xml')) {
    return 'manifest';
  }

  if (inputPath.endsWith('.cls')) {
    return 'single-file';
  }

  // Default to manifest for XML-like files
  const content = fs.readFileSync(inputPath, 'utf-8');
  if (content.includes('<Package') || content.includes('<types>')) {
    return 'manifest';
  }

  throw new Error(`Unable to determine input mode for: ${inputPath}`);
}

/**
 * Extracts Apex class names from a package.xml manifest
 */
export function extractFromManifest(manifestPath: string): string[] {
  const content = fs.readFileSync(manifestPath, 'utf-8');
  const parser = new XMLParser({
    ignoreAttributes: true,
    isArray: (tagName) => tagName === 'members' || tagName === 'types',
  });

  const parsed = parser.parse(content);
  const classNames: string[] = [];

  // Handle Package structure
  const pkg = parsed.Package ?? parsed;
  const types = pkg.types ?? [];

  for (const type of types) {
    if (type.name === 'ApexClass') {
      const members = type.members ?? [];
      // members could be a string (single) or array (multiple)
      if (Array.isArray(members)) {
        classNames.push(...members.filter((m: unknown): m is string => typeof m === 'string'));
      } else if (typeof members === 'string') {
        classNames.push(members);
      }
    }
  }

  return classNames;
}

/**
 * Extracts Apex class names from a directory
 */
export async function extractFromDirectory(dirPath: string): Promise<string[]> {
  const pattern = path.join(dirPath, '**/*.cls').replace(/\\/g, '/');
  const files = await glob(pattern, { nodir: true });

  return files.map((file) => {
    const basename = path.basename(file, '.cls');
    return basename;
  });
}

/**
 * Extracts the Apex class name from a single file path
 */
export function extractFromSingleFile(filePath: string): string[] {
  const basename = path.basename(filePath, '.cls');
  return [basename];
}

/**
 * Main extraction function that detects mode and extracts class names
 */
export async function extractClasses(inputPath: string): Promise<ExtractionResult> {
  const mode = detectInputMode(inputPath);
  let classNames: string[];

  switch (mode) {
    case 'manifest':
      classNames = extractFromManifest(inputPath);
      break;
    case 'directory':
      classNames = await extractFromDirectory(inputPath);
      break;
    case 'single-file':
      classNames = extractFromSingleFile(inputPath);
      break;
  }

  return {
    mode,
    classNames,
    sourcePath: inputPath,
  };
}

/**
 * Extracts classes from multiple source paths (for --source-dir with multiple values)
 */
export async function extractClassesFromMultipleSources(inputPaths: string[]): Promise<ExtractionResult[]> {
  return Promise.all(inputPaths.map((inputPath) => extractClasses(inputPath)));
}

/**
 * Combines all class names from multiple extraction results, removing duplicates
 */
export function combineClassNames(results: ExtractionResult[]): string[] {
  const allNames = results.flatMap((r) => r.classNames);
  return [...new Set(allNames)];
}
