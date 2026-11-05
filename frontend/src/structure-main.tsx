import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import StructureBuilder from './StructureBuilder'
import './structure-entry.css'
createRoot(document.getElementById('root')!).render(<StrictMode><StructureBuilder onBack={()=>{window.location.href='./QD-Simulator.html'}}/></StrictMode>)
