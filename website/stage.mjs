import fs from 'node:fs'
import assert from 'node:assert/strict'
const output = 'website/.worker/plugins'
const files = fs.readdirSync('website/dist', {recursive:true,withFileTypes:true})
assert(files.every(f=>f.isDirectory() || (f.isFile() && /\.(html|js|css|png|webp|jpg|woff2)$/.test(f.name))))
fs.rmSync(output, {recursive:true, force:true})
fs.cpSync('website/dist', output, {recursive:true})
