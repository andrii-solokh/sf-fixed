import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { expect } from 'chai';
import {
  detectInputMode,
  extractFromManifest,
  extractFromDirectory,
  extractFromSingleFile,
  extractClasses,
  combineClassNames,
} from '../../src/utils/class-extractor.js';

describe('class-extractor', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sf-evo-test-'));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  describe('detectInputMode', () => {
    it('should detect manifest mode for package.xml', () => {
      const manifestPath = path.join(tempDir, 'package.xml');
      fs.writeFileSync(
        manifestPath,
        '<?xml version="1.0" encoding="UTF-8"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"></Package>'
      );
      expect(detectInputMode(manifestPath)).to.equal('manifest');
    });

    it('should detect manifest mode for .xml files', () => {
      const xmlPath = path.join(tempDir, 'manifest.xml');
      fs.writeFileSync(
        xmlPath,
        '<?xml version="1.0" encoding="UTF-8"?><Package xmlns="http://soap.sforce.com/2006/04/metadata"></Package>'
      );
      expect(detectInputMode(xmlPath)).to.equal('manifest');
    });

    it('should detect directory mode for directories', () => {
      const dirPath = path.join(tempDir, 'classes');
      fs.mkdirSync(dirPath);
      expect(detectInputMode(dirPath)).to.equal('directory');
    });

    it('should detect single-file mode for .cls files', () => {
      const clsPath = path.join(tempDir, 'MyClass.cls');
      fs.writeFileSync(clsPath, 'public class MyClass {}');
      expect(detectInputMode(clsPath)).to.equal('single-file');
    });

    it('should throw error for non-existent path', () => {
      expect(() => detectInputMode('/non/existent/path')).to.throw('Path does not exist');
    });
  });

  describe('extractFromManifest', () => {
    it('should extract ApexClass members from package.xml', () => {
      const manifestPath = path.join(tempDir, 'package.xml');
      fs.writeFileSync(
        manifestPath,
        `<?xml version="1.0" encoding="UTF-8"?>
<Package xmlns="http://soap.sforce.com/2006/04/metadata">
    <types>
        <members>AccountService</members>
        <members>ContactService</members>
        <name>ApexClass</name>
    </types>
    <types>
        <members>MyTrigger</members>
        <name>ApexTrigger</name>
    </types>
    <version>58.0</version>
</Package>`
      );

      const classNames = extractFromManifest(manifestPath);
      expect(classNames).to.deep.equal(['AccountService', 'ContactService']);
    });

    it('should handle single member', () => {
      const manifestPath = path.join(tempDir, 'package.xml');
      fs.writeFileSync(
        manifestPath,
        `<?xml version="1.0" encoding="UTF-8"?>
<Package xmlns="http://soap.sforce.com/2006/04/metadata">
    <types>
        <members>SingleClass</members>
        <name>ApexClass</name>
    </types>
    <version>58.0</version>
</Package>`
      );

      const classNames = extractFromManifest(manifestPath);
      expect(classNames).to.deep.equal(['SingleClass']);
    });

    it('should return empty array when no ApexClass types', () => {
      const manifestPath = path.join(tempDir, 'package.xml');
      fs.writeFileSync(
        manifestPath,
        `<?xml version="1.0" encoding="UTF-8"?>
<Package xmlns="http://soap.sforce.com/2006/04/metadata">
    <types>
        <members>MyTrigger</members>
        <name>ApexTrigger</name>
    </types>
    <version>58.0</version>
</Package>`
      );

      const classNames = extractFromManifest(manifestPath);
      expect(classNames).to.deep.equal([]);
    });
  });

  describe('extractFromDirectory', () => {
    it('should extract class names from .cls files in directory', async () => {
      const classesDir = path.join(tempDir, 'classes');
      fs.mkdirSync(classesDir);
      fs.writeFileSync(path.join(classesDir, 'AccountService.cls'), 'public class AccountService {}');
      fs.writeFileSync(path.join(classesDir, 'ContactService.cls'), 'public class ContactService {}');
      fs.writeFileSync(path.join(classesDir, 'AccountService.cls-meta.xml'), '<meta/>');

      const classNames = await extractFromDirectory(classesDir);
      expect(classNames.sort()).to.deep.equal(['AccountService', 'ContactService']);
    });

    it('should handle nested directories', async () => {
      const classesDir = path.join(tempDir, 'classes');
      const nestedDir = path.join(classesDir, 'nested');
      fs.mkdirSync(nestedDir, { recursive: true });
      fs.writeFileSync(path.join(classesDir, 'TopLevel.cls'), 'public class TopLevel {}');
      fs.writeFileSync(path.join(nestedDir, 'Nested.cls'), 'public class Nested {}');

      const classNames = await extractFromDirectory(classesDir);
      expect(classNames.sort()).to.deep.equal(['Nested', 'TopLevel']);
    });

    it('should return empty array for empty directory', async () => {
      const emptyDir = path.join(tempDir, 'empty');
      fs.mkdirSync(emptyDir);

      const classNames = await extractFromDirectory(emptyDir);
      expect(classNames).to.deep.equal([]);
    });
  });

  describe('extractFromSingleFile', () => {
    it('should extract class name from file path', () => {
      const classNames = extractFromSingleFile('/path/to/classes/MyClass.cls');
      expect(classNames).to.deep.equal(['MyClass']);
    });

    it('should handle nested paths', () => {
      const classNames = extractFromSingleFile('/src/main/default/classes/deep/MyClass.cls');
      expect(classNames).to.deep.equal(['MyClass']);
    });
  });

  describe('extractClasses', () => {
    it('should extract classes from manifest mode', async () => {
      const manifestPath = path.join(tempDir, 'package.xml');
      fs.writeFileSync(
        manifestPath,
        `<?xml version="1.0" encoding="UTF-8"?>
<Package xmlns="http://soap.sforce.com/2006/04/metadata">
    <types>
        <members>TestClass</members>
        <name>ApexClass</name>
    </types>
    <version>58.0</version>
</Package>`
      );

      const result = await extractClasses(manifestPath);
      expect(result.mode).to.equal('manifest');
      expect(result.classNames).to.deep.equal(['TestClass']);
      expect(result.sourcePath).to.equal(manifestPath);
    });

    it('should extract classes from directory mode', async () => {
      const classesDir = path.join(tempDir, 'classes');
      fs.mkdirSync(classesDir);
      fs.writeFileSync(path.join(classesDir, 'MyClass.cls'), 'public class MyClass {}');

      const result = await extractClasses(classesDir);
      expect(result.mode).to.equal('directory');
      expect(result.classNames).to.deep.equal(['MyClass']);
    });

    it('should extract classes from single-file mode', async () => {
      const clsPath = path.join(tempDir, 'SingleClass.cls');
      fs.writeFileSync(clsPath, 'public class SingleClass {}');

      const result = await extractClasses(clsPath);
      expect(result.mode).to.equal('single-file');
      expect(result.classNames).to.deep.equal(['SingleClass']);
    });
  });

  describe('combineClassNames', () => {
    it('should combine and deduplicate class names', () => {
      const results = [
        { mode: 'manifest' as const, classNames: ['A', 'B', 'C'], sourcePath: '/a' },
        { mode: 'directory' as const, classNames: ['B', 'C', 'D'], sourcePath: '/b' },
      ];

      const combined = combineClassNames(results);
      expect(combined.sort()).to.deep.equal(['A', 'B', 'C', 'D']);
    });

    it('should handle empty results', () => {
      const combined = combineClassNames([]);
      expect(combined).to.deep.equal([]);
    });
  });
});
