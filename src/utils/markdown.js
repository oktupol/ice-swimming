const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const { marked } = require('marked');
const { picture } = require('./images');

// Renders a Markdown fragment to HTML. The fragment is run through EJS first, so it can
// embed responsive images with <%- picture('name.jpg', { … }) %>.
module.exports = function md(filePath) {
    const source = fs.readFileSync(path.resolve(__dirname, filePath), 'utf8');
    return marked(ejs.render(source, { picture }));
};
