module.exports = async function handler(req,res) {
 const {createGithubHandler}=await import('../server/github-app.mjs');
 return createGithubHandler()(req,res);
};
