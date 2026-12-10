import { createRoot } from 'react-dom/client'
import axios from 'axios'
import "@fontsource-variable/inter/wght.css";
import "@fontsource-variable/plus-jakarta-sans/wght.css";
import './index.css'
import App from './App.tsx'
import { clearSearchCache } from './lib/searchCache'

axios.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error?.response?.status === 401 && localStorage.getItem("token")) {
            localStorage.removeItem("token");
            clearSearchCache();
            if (window.location.pathname !== "/signin") {
                window.location.assign("/signin");
            }
        }
        return Promise.reject(error);
    }
);

createRoot(document.getElementById('root')!).render(
    <App />
)
