export class Readable {
  static fromWeb(body: unknown) {
    return body;
  }
}

const streamDefault = { Readable };
export default streamDefault;
