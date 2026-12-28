import http.server,sys,os,functools
R=sys.argv[1]
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self,path):
        self.directory=os.path.join(R,open(os.path.join(R,"scripts/current")).read().strip())
        return super().translate_path(path)
    def end_headers(self):
        self.send_header("Cache-Control","max-age=600");super().end_headers()
    def log_message(self,*a): pass
http.server.ThreadingHTTPServer(("127.0.0.1",8196),H).serve_forever()
