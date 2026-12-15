import {defineConfig} from 'astro/config'
export default defineConfig({base:process.env.FOLIO_SITE_BASE || '/plugins/',trailingSlash:'always'})
