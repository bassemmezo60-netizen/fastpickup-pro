import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

const zip = new JSZip();

function addDirectoryToZip(dirPath, zipFolder) {
  const items = fs.readdirSync(dirPath);

  for (const item of items) {
    if (
      item === 'node_modules' ||
      item === '.git' ||
      item === 'dist' ||
      item === 'FastPickup-App.zip' ||
      item === 'FastPickup-App.tar.gz' ||
      item.startsWith('.')
    ) {
      continue;
    }

    const fullPath = path.join(dirPath, item);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      const subFolder = zipFolder.folder(item);
      addDirectoryToZip(fullPath, subFolder);
    } else {
      const fileData = fs.readFileSync(fullPath);
      zipFolder.file(item, fileData);
    }
  }
}

async function createZip() {
  console.log('Creating FastPickup-App.zip...');
  addDirectoryToZip('.', zip);

  const content = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  fs.writeFileSync('public/FastPickup-App.zip', content);
  console.log('FastPickup-App.zip created successfully! Size:', (content.length / 1024 / 1024).toFixed(2), 'MB');
}

createZip().catch(console.error);
