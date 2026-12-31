import { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
export declare const photoVersion: (stored: string) => string;
export declare const isPhotoLink: (value?: string | null) => boolean;
export declare function readStoredPhoto(stored?: string | null): {
    type: string;
    bytes: Buffer<ArrayBuffer>;
};
export declare function withPhotoLinks(value: any, baseUrl: string): any;
export declare class PhotoLinksInterceptor implements NestInterceptor {
    intercept(context: ExecutionContext, next: CallHandler): Observable<any>;
}
