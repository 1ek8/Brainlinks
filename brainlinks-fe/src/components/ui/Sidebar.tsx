import { useNavigate } from "react-router-dom";
import { BrainLinksIcon } from "../../icons/BrainLinksIcon";
import { TwitterIcon } from "../../icons/TwitterIcon";
import { YoutubeIcon } from "../../icons/YoutubeIcon";
import { SideBarItem } from "./SidebarItem";
import { clearSearchCache } from "../../lib/searchCache";

interface SidebarProps {
    activeType: string | null;
    onSelectType: (type: string | null) => void;
}

const AllIcon = <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="size-5"><path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" /></svg>;

const TextIcon = <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="size-5"><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" /></svg>;

export function Sidebar({activeType, onSelectType}: SidebarProps) {
    const navigate = useNavigate();

    function logout() {
        clearSearchCache();
        localStorage.removeItem("token");
        navigate("/signin");
    }

    return <div className="h-screen w-60 border-r-3 border-purple-100 bg-white fixed left-0 top-0 p-2 pt-4 flex flex-col">
        <div className="text-3xl flex items-center pb-4 ml-3 my-4 font-display tracking-tight">Brainlinks    {<BrainLinksIcon/>} </div>

        <SideBarItem icon = {AllIcon} text = "All" active={activeType === null} onClick={() => onSelectType(null)} />
        <SideBarItem icon = {<TwitterIcon />} text = "Twitter" active={activeType === "twitter"} onClick={() => onSelectType("twitter")} />
        <SideBarItem icon = {<YoutubeIcon/>} text = "Youtube" active={activeType === "youtube"} onClick={() => onSelectType("youtube")} />
        <SideBarItem icon = {TextIcon} text = "Text" active={activeType === "text"} onClick={() => onSelectType("text")} />

        <div className="mt-auto">
            <button onClick={logout} className="w-full inline-flex p-2 items-center justify-center gap-2 rounded-md text-[17px] font-medium my-1 text-red-600 hover:bg-red-50 hover:text-red-700 cursor-pointer">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="size-5"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m-3 0 3-3m0 0-3-3m3 3H3" /></svg>
                Logout
            </button>
        </div>
    </div>

}