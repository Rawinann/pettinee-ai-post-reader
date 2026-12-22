export function takeTeamToken(location,history){
 const value=new URLSearchParams(location.hash.replace(/^#/,''));
 if(!value.has('t'))return null;
 const token=value.get('t');
 history.replaceState(null,'',location.pathname+location.search);
 return token;
}
