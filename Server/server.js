import http from "http";

const server = http.createServer((_, response) => {
  response.writeHead(200);
  response.end("Hello world");
});

server.listen(3000, () => console.log("Hello world"));
