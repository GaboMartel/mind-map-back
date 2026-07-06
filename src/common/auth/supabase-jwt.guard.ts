import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  createHmac,
  createPublicKey,
  createVerify,
  JsonWebKey,
  KeyObject,
  timingSafeEqual,
} from 'crypto';
import { AuthenticatedUser } from './authenticated-user.interface';

interface RequestWithUser {
  headers: Record<string, string | undefined>;
  user?: AuthenticatedUser;
}

@Injectable()
export class SupabaseJwtGuard implements CanActivate {
  private jwksCache?: {
    expiresAt: number;
    keys: Array<JsonWebKey & { kid?: string }>;
  };

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = this.readBearerToken(request.headers.authorization);
    const claims = await this.verifyAndDecode(token);
    const userId = this.pickString(claims.sub);

    if (!userId) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }

    request.user = {
      id: userId,
      email: this.pickString(claims.email),
      displayName: this.pickDisplayName(claims),
      rawClaims: claims,
    };

    return true;
  }

  private readBearerToken(authorization?: string) {
    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }

    return authorization.slice('Bearer '.length).trim();
  }

  private async verifyAndDecode(
    token: string,
  ): Promise<Record<string, unknown>> {
    const [header, payload, signature] = token.split('.');

    if (!header || !payload || !signature) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }

    try {
      const claims = this.parseObject(
        Buffer.from(payload, 'base64url').toString('utf8'),
      );
      const jwksUrl = process.env.SUPABASE_JWKS_URL;
      const jwtSecret = process.env.SUPABASE_JWT_SECRET;
      const decodedHeader = this.parseObject(
        Buffer.from(header, 'base64url').toString('utf8'),
      );

      if (
        (decodedHeader.alg === 'RS256' || decodedHeader.alg === 'ES256') &&
        jwksUrl
      ) {
        await this.verifySignature(
          `${header}.${payload}`,
          signature,
          decodedHeader,
          jwksUrl,
        );
      } else if (decodedHeader.alg === 'HS256' && jwtSecret) {
        this.verifyHs256Signature(`${header}.${payload}`, signature, jwtSecret);
      } else if (jwksUrl || jwtSecret) {
        throw new UnauthorizedException('AUTH_INVALID_TOKEN');
      } else if (process.env.NODE_ENV !== 'development') {
        throw new UnauthorizedException('AUTH_PROVIDER_NOT_CONFIGURED');
      }

      this.assertTemporalClaims(claims);
      this.assertIssuer(claims);

      return claims;
    } catch {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }
  }

  private async verifySignature(
    signingInput: string,
    signature: string,
    header: Record<string, unknown>,
    jwksUrl: string,
  ) {
    if (
      (header.alg !== 'RS256' && header.alg !== 'ES256') ||
      typeof header.kid !== 'string'
    ) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }

    const key = await this.getPublicKey(jwksUrl, header.kid);
    const verifier = createVerify('SHA256');
    verifier.update(signingInput);
    verifier.end();

    const verified =
      header.alg === 'ES256'
        ? verifier.verify(
            { key, dsaEncoding: 'ieee-p1363' },
            Buffer.from(signature, 'base64url'),
          )
        : verifier.verify(key, Buffer.from(signature, 'base64url'));

    if (!verified) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }
  }

  private async getPublicKey(jwksUrl: string, kid: string): Promise<KeyObject> {
    const cache = await this.getJwks(jwksUrl);
    const jwk = cache.keys.find((key) => key.kid === kid);

    if (!jwk) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }

    return createPublicKey({ key: jwk, format: 'jwk' });
  }

  private verifyHs256Signature(
    signingInput: string,
    signature: string,
    jwtSecret: string,
  ) {
    const expected = createHmac('sha256', jwtSecret)
      .update(signingInput)
      .digest('base64url');

    const expectedBuffer = Buffer.from(expected);
    const receivedBuffer = Buffer.from(signature);

    if (
      expectedBuffer.length !== receivedBuffer.length ||
      !timingSafeEqual(expectedBuffer, receivedBuffer)
    ) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }
  }

  private async getJwks(jwksUrl: string) {
    if (this.jwksCache && this.jwksCache.expiresAt > Date.now()) {
      return this.jwksCache;
    }

    const response = await fetch(jwksUrl);

    if (!response.ok) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }

    const body = (await response.json()) as {
      keys?: Array<JsonWebKey & { kid?: string }>;
    };
    this.jwksCache = {
      keys: body.keys ?? [],
      expiresAt: Date.now() + 1000 * 60 * 10,
    };

    return this.jwksCache;
  }

  private assertTemporalClaims(claims: Record<string, unknown>) {
    if (typeof claims.exp === 'number' && claims.exp * 1000 < Date.now()) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }
  }

  private assertIssuer(claims: Record<string, unknown>) {
    const expectedIssuer = process.env.SUPABASE_JWT_ISSUER;

    if (expectedIssuer && claims.iss !== expectedIssuer) {
      throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    }
  }

  private pickString(value: unknown) {
    return typeof value === 'string' ? value : undefined;
  }

  private pickDisplayName(claims: Record<string, unknown>) {
    const userMetadata = this.asObject(claims.user_metadata);
    const appMetadata = this.asObject(claims.app_metadata);
    return (
      this.pickString(userMetadata?.display_name) ??
      this.pickString(userMetadata?.full_name) ??
      this.pickString(userMetadata?.name) ??
      this.pickString(appMetadata?.display_name)
    );
  }

  private parseObject(value: string): Record<string, unknown> {
    const parsed: unknown = JSON.parse(value);
    const result = this.asObject(parsed);
    if (!result) throw new UnauthorizedException('AUTH_INVALID_TOKEN');
    return result;
  }

  private asObject(value: unknown): Record<string, unknown> | undefined {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  }
}
