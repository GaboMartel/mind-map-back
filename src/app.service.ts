import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getRoot() {
    return {
      name: 'MindMap Live API',
      status: 'ok',
      version: '0.1.0',
    };
  }
}
