import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { fileURLToPath } from 'node:url'
export default defineConfig({root:fileURLToPath(new URL('./structure',import.meta.url)),plugins:[react(),viteSingleFile()],publicDir:false,build:{outDir:fileURLToPath(new URL('./dist-structure',import.meta.url)),emptyOutDir:true}})
