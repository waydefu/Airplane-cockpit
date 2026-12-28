# serve.py PORT ROOT SRC: ROOT with another folder for /src
import http.server,sys,os
port,root,src=int(sys.argv[1]),sys.argv[2],sys.argv[3]
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a): super().__init__(*a,directory=root)
    def translate_path(s,p):
        q=super().translate_path(p); d=root+"/src/"
        return os.path.join(src,q[len(d):]) if q.startswith(d) else q
    def end_headers(s): s.send_header("Cache-Control","no-store"); super().end_headers()
    def log_message(s,*a): pass
http.server.ThreadingHTTPServer(("127.0.0.1",port),H).serve_forever()
