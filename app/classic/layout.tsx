/* The classic and collection screens have separate global styles. Use a full navigation on return. */
/* eslint-disable @next/next/no-html-link-for-pages */
import "../globals.css";
export default function ClassicLayout({children}:{children:React.ReactNode}){return <>{children}<a style={{position:"fixed",bottom:16,right:16,zIndex:40,borderRadius:24,fontSize:13,background:"#efe4ce",color:"#231e19",padding:"9px 15px",boxShadow:"0 3px 16px #17131620"}} href="/">← My collection</a></>}
