export class Server {
  listening = false;
  address() {
    return null;
  }
  once() {
    return this;
  }
  close(cb?: () => void) {
    cb?.();
  }
}

const httpDefault = { Server };
export default httpDefault;
