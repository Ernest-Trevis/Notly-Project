import http, { IncomingMessage, ServerResponse } from "http";

const Server = http.createServer(
  (request: IncomingMessage, response: ServerResponse<IncomingMessage>) => {
    response.writeHead(200);
    response.end("Notly Project Server configuration");
  }
);

Server.listen(3000, () =>
  process.stdout.write("Notly project server listening at port 3000")
);
