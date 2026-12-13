import { defineConfig } from 'vite'
import { brandName } from './src/brand'
export default defineConfig({ base: './', plugins:[{name:'brand-title',transformIndexHtml: html=>html.replaceAll('%APP_NAME%',brandName)}] })
