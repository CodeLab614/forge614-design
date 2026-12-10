export const THEME_SCRIPT = `(function(){
	var preference;
	try{preference=localStorage.getItem("theme")}catch(error){preference=null}
	var dark=preference==="dark"||(preference!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
	if(dark){document.documentElement.classList.add("dark")}else{document.documentElement.classList.remove("dark")}
})();`;
