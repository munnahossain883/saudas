import { auth } from '../lib/firebase';
import {
  BackendErrorCategory,
  classifyErrorCategory,
  getBengaliErrorMessage,
} from './logic';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export class FirestoreAppError extends Error {
  public readonly info: FirestoreErrorInfo;
  public readonly category: BackendErrorCategory;

  constructor(messageBn: string, info: FirestoreErrorInfo, category: BackendErrorCategory) {
    super(messageBn);
    this.name = 'FirestoreAppError';
    this.info = info;
    this.category = category;
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  const category = classifyErrorCategory(error);
  const friendlyMessageBn = getBengaliErrorMessage(category);
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new FirestoreAppError(friendlyMessageBn, errInfo, category);
}
