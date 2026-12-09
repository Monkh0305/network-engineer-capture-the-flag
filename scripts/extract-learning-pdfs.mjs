import fs from 'node:fs/promises';
import path from 'node:path';
import { PDFParse } from 'pdf-parse';

const source = 'C:/Users/ad/Desktop/lab-1';
const output = path.resolve('docs/learning-pdf-extracts');
await fs.mkdir(output, { recursive: true });
for (const name of (await fs.readdir(source)).filter((file) => file.toLowerCase().endsWith('.pdf'))) {
  const parser = new PDFParse({ data: await fs.readFile(path.join(source, name)) });
  const result = await parser.getText();
  await parser.destroy();
  const safeName = name.replace(/\.pdf$/i, '.txt');
  await fs.writeFile(path.join(output, safeName), result.text, 'utf8');
  console.log(`${name}: ${result.total} pages, ${result.text.length} characters`);
}
