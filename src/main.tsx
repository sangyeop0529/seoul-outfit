import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './App.css'
import { edition } from './editions'

// 언어별 줄바꿈 규칙(CSS :lang)이 빌드 설정과 상관없이 맞게 적용되도록
document.documentElement.lang = edition.ui.lang

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
