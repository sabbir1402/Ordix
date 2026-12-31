import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { BUSINESS_TEMPLATES } from '../config/businessTemplates';
import { DEFAULT_ROLE_CONFIGS } from '../config/roles';
import {
  calculateCostTotal,
  calculatePaymentState,
  formatOrderCode,
} from '../lib/calculations';
import { sanitizeExternalUrl } from '../lib/validation';
import type {
  AssignableRoleKey,
  AuditAction,
  AuditEntityType,
  AuditLog,
  Business,
  CostBreakdown,
  JobAssignment,
  Order,
  Payment,
  PaymentMethod,
  ProofStatus,
  RoleConfig,
  RolePermissionsMap,
  UserProfile,
} from '../types/oms';

const COUNTER_DOC_REF = () => doc(db, 'meta', 'counters');

function newId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export async function ensureUserProfile(authUser: {
  uid: string;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
}): Promise<UserProfile> {
  const profileRef = doc(db, 'user_profiles', authUser.uid);
  const privateRef = doc(db, 'user_profiles', authUser.uid, 'private', 'info');
  const isBootstrapped =
    authUser.emailVerified &&
    authUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  try {
    const snap = await getDoc(profileRef);
    if (!snap.exists()) {
      const payload = {
        uid: authUser.uid,
        displayName: (authUser.displayName || authUser.email?.split('@')[0] || 'Team Member').slice(0, 120),
        roleKey: isBootstrapped ? 'super_admin' : 'pending',
        department: isBootstrapped ? 'Executive Administration' : 'Unassigned',
        isActive: true,
        businessIds: [] as string[],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const batch = writeBatch(db);
      batch.set(profileRef, payload);
      batch.set(privateRef, {
        email: (authUser.email || 'unknown@local').slice(0, 160),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return {
        uid: authUser.uid,
        displayName: payload.displayName,
        roleKey: payload.roleKey as UserProfile['roleKey'],
        department: payload.department,
        isActive: true,
        businessIds: [],
        email: authUser.email || undefined,
      };
    }

    const data = snap.data() as UserProfile;
    let email = authUser.email || undefined;
    try {
      const privSnap = await getDoc(privateRef);
      if (privSnap.exists()) {
        email = (privSnap.data().email as string) || email;
      }
    } catch {
      // ignore if private info absent
    }
    return { ...data, email };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `user_profiles/${authUser.uid}`);
  }
}

export async function loadBusinesses(): Promise<Business[]> {
  try {
    const q = query(collection(db, 'businesses'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Business, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'businesses');
  }
}

export async function loadRoles(): Promise<RoleConfig[]> {
  try {
    const q = query(collection(db, 'roles'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoleConfig, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'roles');
  }
}

export async function loadUsers(isAdmin: boolean, currentUid: string): Promise<UserProfile[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'user_profiles'), limit(100))
      : query(collection(db, 'user_profiles'), where('uid', '==', currentUid), limit(1));
    const snap = await getDocs(q);
    const profiles = snap.docs.map((d) => d.data() as UserProfile);
    return profiles;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'user_profiles');
  }
}

export async function loadOrders(options: {
  businessId?: string;
  onlyAssignedToUid?: string;
}): Promise<Order[]> {
  try {
    const constraints = [];
    if (options.onlyAssignedToUid) {
      constraints.push(where('assignedToUid', '==', options.onlyAssignedToUid));
    } else if (options.businessId && options.businessId !== 'all') {
      constraints.push(where('businessId', '==', options.businessId));
    }
    constraints.push(limit(150));

    const q = query(collection(db, 'orders'), ...constraints);
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
    return rows.sort((a, b) => {
      const ta = getMillis(a.createdAt);
      const tb = getMillis(b.createdAt);
      return tb - ta;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export async function loadOrderPayments(orderId: string): Promise<Payment[]> {
  try {
    const q = query(collection(db, 'orders', orderId, 'payments'), limit(100));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Payment, 'id'>) }));
    return rows.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `orders/${orderId}/payments`);
  }
}

export async function loadAssignments(options: {
  onlyAssigneeUid?: string;
  businessId?: string;
}): Promise<JobAssignment[]> {
  try {
    const constraints = [];
    if (options.onlyAssigneeUid) {
      constraints.push(where('assigneeUid', '==', options.onlyAssigneeUid));
    } else if (options.businessId && options.businessId !== 'all') {
      constraints.push(where('businessId', '==', options.businessId));
    }
    constraints.push(limit(150));

    const q = query(collection(db, 'job_assignments'), ...constraints);
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JobAssignment, 'id'>) }));
    return rows.sort((a, b) => getMillis(b.updatedAt) - getMillis(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'job_assignments');
  }
}

export async function loadAuditLogs(businessId?: string): Promise<AuditLog[]> {
  try {
    const constraints = [];
    if (businessId && businessId !== 'all') {
      constraints.push(where('businessId', '==', businessId));
    }
    constraints.push(orderBy('createdAt', 'desc'));
    constraints.push(limit(120));
    const q = query(collection(db, 'audit_logs'), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
  } catch {
    // Fallback without composite index requirement if businessId filter lacks index
    try {
      const q2 = query(collection(db, 'audit_logs'), limit(120));
      const snap2 = await getDocs(q2);
      const rows = snap2.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
      const filtered =
        businessId && businessId !== 'all' ? rows.filter((r) => r.businessId === businessId) : rows;
      return filtered.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, 'audit_logs');
    }
  }
}

function getMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') return new Date(ts).getTime() || 0;
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function addAuditLogToBatch(
  batch: ReturnType<typeof writeBatch>,
  params: {
    businessId: string;
    actor: UserProfile;
    entityType: AuditEntityType;
    entityId: string;
    entityLabel: string;
    action: AuditAction;
    oldValues?: Record<string, unknown>;
    newValues?: Record<string, unknown>;
    note?: string;
  }
) {
  const logId = newId('aud');
  const logRef = doc(db, 'audit_logs', logId);
  const payload: Record<string, unknown> = {
    businessId: params.businessId,
    userId: params.actor.uid,
    userName: params.actor.displayName.slice(0, 120),
    entityType: params.entityType,
    entityId: params.entityId,
    entityLabel: params.entityLabel.slice(0, 160),
    action: params.action,
    createdAt: serverTimestamp(),
  };
  if (params.oldValues) payload.oldValues = params.oldValues;
  if (params.newValues) payload.newValues = params.newValues;
  if (params.note) payload.note = params.note.slice(0, 500);
  batch.set(logRef, payload);
}

export async function createOrderWithAudit(params: {
  business: Business;
  actor: UserProfile;
  jobTitle: string;
  customerName: string;
  customerPhone?: string;
  customerAddress?: string;
  customFields: Record<string, unknown>;
  costBreakdown: CostBreakdown;
  proofStatus: ProofStatus;
  designFileUrl?: string;
  estimatedDeliveryDate?: string;
  assignedToUid?: string;
  assignedToName?: string;
  notes?: string;
  advancePayment?: {
    amount: number;
    method: PaymentMethod;
    transactionId?: string;
    note?: string;
  };
}): Promise<string> {
  const orderId = newId('ord');
  const totalAmount = calculateCostTotal(params.costBreakdown);
  const cleanUrl = sanitizeExternalUrl(params.designFileUrl);

  // Strict advance validation before starting transaction
  const rawAdvance = Number(params.advancePayment?.amount ?? 0);
  if (Number.isNaN(rawAdvance) || rawAdvance < 0) {
    throw new Error('Advance payment cannot be negative.');
  }
  if (rawAdvance > totalAmount + 0.005) {
    throw new Error('Advance payment cannot exceed the total order amount.');
  }
  const hasAdvance = Boolean(params.advancePayment && rawAdvance > 0 && totalAmount > 0);
  const advanceAmount = hasAdvance ? Math.min(rawAdvance, totalAmount) : 0;
  const initialPaymentState = calculatePaymentState(totalAmount, advanceAmount);

  try {
    await runTransaction(db, async (tx) => {
      const counterRef = COUNTER_DOC_REF();
      const counterSnap = await tx.get(counterRef);
      const nextSeq = counterSnap.exists() ? Number(counterSnap.data().nextSequence) || 1001 : 1001;
      const orderCode = formatOrderCode(params.business.orderPrefix, nextSeq);

      tx.set(counterRef, {
        nextSequence: nextSeq + 1,
        updatedAt: serverTimestamp(),
      });

      const orderRef = doc(db, 'orders', orderId);
      const initialStage = params.business.workflowStages[0] || 'Pending';

      const orderPayload = {
        businessId: params.business.id,
        businessType: params.business.businessType,
        orderCode,
        jobTitle: params.jobTitle.trim().slice(0, 160),
        customerName: params.customerName.trim().slice(0, 120),
        customerPhone: (params.customerPhone || '').trim().slice(0, 40),
        customerAddress: (params.customerAddress || '').trim().slice(0, 300),
        customFields: params.customFields,
        costBreakdown: {
          designCharge: Number(params.costBreakdown.designCharge) || 0,
          plateSetupCharge: Number(params.costBreakdown.plateSetupCharge) || 0,
          printMaterialCost: Number(params.costBreakdown.printMaterialCost) || 0,
          finishingCost: Number(params.costBreakdown.finishingCost) || 0,
          deliveryCharge: Number(params.costBreakdown.deliveryCharge) || 0,
          discount: Number(params.costBreakdown.discount) || 0,
        },
        totalAmount,
        paidAmount: initialPaymentState.paidAmount,
        dueAmount: initialPaymentState.dueAmount,
        paymentStatus: initialPaymentState.paymentStatus,
        workflowStage: initialStage,
        proofStatus: params.proofStatus,
        designFileUrl: cleanUrl,
        estimatedDeliveryDate: (params.estimatedDeliveryDate || '').slice(0, 30),
        assignedToUid: (params.assignedToUid || '').slice(0, 128),
        assignedToName: (params.assignedToName || '').slice(0, 120),
        notes: (params.notes || '').slice(0, 1000),
        deleteRequested: false,
        createdBy: params.actor.uid,
        createdByName: params.actor.displayName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      tx.set(orderRef, orderPayload);

      if (params.assignedToUid && params.assignedToName) {
        const assignId = newId('job');
        tx.set(doc(db, 'job_assignments', assignId), {
          businessId: params.business.id,
          orderId,
          orderCode,
          jobTitle: orderPayload.jobTitle,
          assigneeUid: params.assignedToUid,
          assigneeName: params.assignedToName,
          stage: initialStage,
          priority: 'normal',
          dueDate: orderPayload.estimatedDeliveryDate,
          status: 'open',
          notes: orderPayload.notes.slice(0, 600),
          createdBy: params.actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const createLogRef = doc(db, 'audit_logs', newId('aud'));
      tx.set(createLogRef, {
        businessId: params.business.id,
        userId: params.actor.uid,
        userName: params.actor.displayName.slice(0, 120),
        entityType: 'order',
        entityId: orderId,
        entityLabel: `${orderCode} · ${orderPayload.jobTitle}`.slice(0, 160),
        action: 'CREATE',
        newValues: {
          orderCode,
          jobTitle: orderPayload.jobTitle,
          customerName: orderPayload.customerName,
          totalAmount,
          paidAmount: initialPaymentState.paidAmount,
          dueAmount: initialPaymentState.dueAmount,
          paymentStatus: initialPaymentState.paymentStatus,
          workflowStage: initialStage,
          proofStatus: params.proofStatus,
        },
        note: `Created new ${params.business.businessType.replace('_', ' ')} order`,
        createdAt: serverTimestamp(),
      });

      // Atomically insert initial advance payment + PAYMENT_ADDED audit log in the SAME transaction
      if (hasAdvance && params.advancePayment) {
        const payId = newId('pay');
        const isFull = initialPaymentState.paymentStatus === 'paid';
        const payNote =
          params.advancePayment.note?.trim() ||
          (isFull ? 'Full payment collected on order creation' : 'Advance payment on order creation');
        const txnRef = (params.advancePayment.transactionId || '').trim().slice(0, 100);

        tx.set(doc(db, 'orders', orderId, 'payments', payId), {
          orderId,
          orderCode,
          businessId: params.business.id,
          amount: initialPaymentState.paidAmount,
          method: params.advancePayment.method,
          transactionId: txnRef,
          receivedByUid: params.actor.uid,
          receivedByName: params.actor.displayName.slice(0, 120),
          note: payNote.slice(0, 400),
          createdAt: serverTimestamp(),
        });

        const payLogRef = doc(db, 'audit_logs', newId('aud'));
        tx.set(payLogRef, {
          businessId: params.business.id,
          userId: params.actor.uid,
          userName: params.actor.displayName.slice(0, 120),
          entityType: 'payment',
          entityId: orderId,
          entityLabel: `${orderCode} · ${isFull ? 'Full Payment' : 'Advance Payment'}`,
          action: 'PAYMENT_ADDED',
          oldValues: {
            paidAmount: 0,
            dueAmount: totalAmount,
            paymentStatus: 'unpaid',
          },
          newValues: {
            paidAmount: initialPaymentState.paidAmount,
            dueAmount: initialPaymentState.dueAmount,
            paymentStatus: initialPaymentState.paymentStatus,
            paymentAdded: initialPaymentState.paidAmount,
            method: params.advancePayment.method,
            transactionId: txnRef,
          },
          note: payNote.slice(0, 500),
          createdAt: serverTimestamp(),
        });
      }
    });

    return orderId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'orders');
  }
}

export async function recordPaymentWithAudit(params: {
  order: Order;
  actor: UserProfile;
  amount: number;
  method: PaymentMethod;
  transactionId?: string;
  note?: string;
}): Promise<void> {
  const payId = newId('pay');
  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', params.order.id);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error('Order not found');
      }
      const current = orderSnap.data() as Order;
      const newPaid = (Number(current.paidAmount) || 0) + Number(params.amount);
      const nextState = calculatePaymentState(Number(current.totalAmount) || 0, newPaid);

      const paymentRef = doc(db, 'orders', params.order.id, 'payments', payId);
      tx.set(paymentRef, {
        orderId: params.order.id,
        orderCode: current.orderCode,
        businessId: current.businessId,
        amount: Number(params.amount),
        method: params.method,
        transactionId: (params.transactionId || '').trim().slice(0, 100),
        receivedByUid: params.actor.uid,
        receivedByName: params.actor.displayName.slice(0, 120),
        note: (params.note || '').trim().slice(0, 400),
        createdAt: serverTimestamp(),
      });

      tx.update(orderRef, {
        paidAmount: nextState.paidAmount,
        dueAmount: nextState.dueAmount,
        paymentStatus: nextState.paymentStatus,
        updatedAt: serverTimestamp(),
      });

      const logRef = doc(db, 'audit_logs', newId('aud'));
      tx.set(logRef, {
        businessId: current.businessId,
        userId: params.actor.uid,
        userName: params.actor.displayName.slice(0, 120),
        entityType: 'payment',
        entityId: params.order.id,
        entityLabel: `${current.orderCode} · Payment`,
        action: 'PAYMENT_ADDED',
        oldValues: {
          paidAmount: current.paidAmount,
          dueAmount: current.dueAmount,
          paymentStatus: current.paymentStatus,
        },
        newValues: {
          paidAmount: nextState.paidAmount,
          dueAmount: nextState.dueAmount,
          paymentStatus: nextState.paymentStatus,
          paymentAdded: Number(params.amount),
          method: params.method,
          transactionId: (params.transactionId || '').trim(),
        },
        note: (params.note || `Recorded ${params.method} payment`).slice(0, 500),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${params.order.id}/payments/${payId}`);
  }
}

export async function updateOrderStageWithAudit(params: {
  order: Order;
  actor: UserProfile;
  nextStage: string;
  proofStatus?: ProofStatus;
  designFileUrl?: string;
  note?: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const orderRef = doc(db, 'orders', params.order.id);
  const updates: Record<string, unknown> = {
    workflowStage: params.nextStage,
    updatedAt: serverTimestamp(),
  };
  const oldValues: Record<string, unknown> = { workflowStage: params.order.workflowStage };
  const newValues: Record<string, unknown> = { workflowStage: params.nextStage };

  if (params.proofStatus && params.proofStatus !== params.order.proofStatus) {
    updates.proofStatus = params.proofStatus;
    oldValues.proofStatus = params.order.proofStatus;
    newValues.proofStatus = params.proofStatus;
  }
  if (params.designFileUrl !== undefined) {
    const clean = sanitizeExternalUrl(params.designFileUrl);
    updates.designFileUrl = clean;
    oldValues.designFileUrl = params.order.designFileUrl || '';
    newValues.designFileUrl = clean;
  }
  batch.update(orderRef, updates);

  addAuditLogToBatch(batch, {
    businessId: params.order.businessId,
    actor: params.actor,
    entityType: 'order',
    entityId: params.order.id,
    entityLabel: `${params.order.orderCode} · ${params.order.jobTitle}`,
    action: 'STATUS_CHANGE',
    oldValues,
    newValues,
    note: params.note || `Moved stage from ${params.order.workflowStage} to ${params.nextStage}`,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${params.order.id}`);
  }
}

export async function requestOrderDeleteWithAudit(order: Order, actor: UserProfile, reason: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', order.id), {
    deleteRequested: true,
    updatedAt: serverTimestamp(),
  });
  addAuditLogToBatch(batch, {
    businessId: order.businessId,
    actor,
    entityType: 'order',
    entityId: order.id,
    entityLabel: `${order.orderCode} · ${order.jobTitle}`,
    action: 'DELETE_REQUEST',
    oldValues: { deleteRequested: false },
    newValues: { deleteRequested: true },
    note: reason || 'Requested order cancellation/deletion review',
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function updateOrderDetailsWithAudit(params: {
  order: Order;
  actor: UserProfile;
  updates: Partial<Pick<Order, 'jobTitle' | 'customerName' | 'customerPhone' | 'customerAddress' | 'proofStatus' | 'designFileUrl' | 'estimatedDeliveryDate' | 'assignedToUid' | 'assignedToName' | 'notes'>>;
  note?: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const safeUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const oldValues: Record<string, unknown> = {};
  const newValues: Record<string, unknown> = {};

  Object.entries(params.updates).forEach(([k, v]) => {
    if (k === 'designFileUrl') {
      const clean = sanitizeExternalUrl(String(v || ''));
      safeUpdates[k] = clean;
      oldValues[k] = params.order.designFileUrl || '';
      newValues[k] = clean;
    } else if (v !== undefined) {
      safeUpdates[k] = v;
      oldValues[k] = (params.order as unknown as Record<string, unknown>)[k];
      newValues[k] = v;
    }
  });

  batch.update(doc(db, 'orders', params.order.id), safeUpdates);

  addAuditLogToBatch(batch, {
    businessId: params.order.businessId,
    actor: params.actor,
    entityType: 'order',
    entityId: params.order.id,
    entityLabel: `${params.order.orderCode} · ${params.order.jobTitle}`,
    action: 'UPDATE',
    oldValues,
    newValues,
    note: params.note || 'Updated order details',
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${params.order.id}`);
  }
}

export async function updateAssignmentStatus(params: {
  assignment: JobAssignment;
  actor: UserProfile;
  status: JobAssignment['status'];
  stage: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'job_assignments', params.assignment.id), {
    status: params.status,
    stage: params.stage,
    updatedAt: serverTimestamp(),
  });
  addAuditLogToBatch(batch, {
    businessId: params.assignment.businessId,
    actor: params.actor,
    entityType: 'job_assignment',
    entityId: params.assignment.id,
    entityLabel: `${params.assignment.orderCode} · ${params.assignment.jobTitle}`,
    action: 'STATUS_CHANGE',
    oldValues: { status: params.assignment.status, stage: params.assignment.stage },
    newValues: { status: params.status, stage: params.stage },
    note: `Updated task to ${params.status} (${params.stage})`,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `job_assignments/${params.assignment.id}`);
  }
}

export async function saveBusinessConfig(params: {
  businessId?: string;
  actor: UserProfile;
  data: Omit<Business, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>;
  oldData?: Business;
}): Promise<string> {
  const id = params.businessId || newId('biz');
  const isNew = !params.businessId;
  const batch = writeBatch(db);
  const ref = doc(db, 'businesses', id);

  if (isNew) {
    batch.set(ref, {
      ...params.data,
      createdBy: params.actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(ref, {
      ...params.data,
      updatedAt: serverTimestamp(),
    });
  }

  addAuditLogToBatch(batch, {
    businessId: id,
    actor: params.actor,
    entityType: 'business',
    entityId: id,
    entityLabel: params.data.name,
    action: isNew ? 'CREATE' : 'UPDATE',
    oldValues: params.oldData
      ? {
          name: params.oldData.name,
          workflowStages: params.oldData.workflowStages,
          customFieldCount: params.oldData.customFields.length,
        }
      : undefined,
    newValues: {
      name: params.data.name,
      businessType: params.data.businessType,
      workflowStages: params.data.workflowStages,
      customFieldCount: params.data.customFields.length,
    },
    note: isNew ? 'Created new business profile' : 'Updated business configuration schema',
  });

  try {
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, `businesses/${id}`);
  }
}

export async function saveBusinessBranding(params: {
  business: Business;
  actor: UserProfile;
  branding: {
    name: string;
    tagline?: string;
    logoUrl?: string;
    address?: string;
    phone?: string;
    email?: string;
    taxRegNo?: string;
    currencySymbol: string;
    currency?: string;
  };
}): Promise<void> {
  const { business, actor, branding } = params;
  const cleanName = branding.name.trim().slice(0, 120);
  const cleanTagline = (branding.tagline || '').trim().slice(0, 160);
  const cleanLogo = (branding.logoUrl || '').trim();
  const cleanAddress = (branding.address || '').trim().slice(0, 300);
  const cleanPhone = (branding.phone || '').trim().slice(0, 60);
  const cleanEmail = (branding.email || '').trim().slice(0, 160);
  const cleanTax = (branding.taxRegNo || '').trim().slice(0, 80);
  const cleanSymbol = branding.currencySymbol.trim().slice(0, 8) || '৳';
  const cleanCurrency = (branding.currency || business.currency || 'BDT').trim().slice(0, 8);

  const batch = writeBatch(db);
  batch.update(doc(db, 'businesses', business.id), {
    name: cleanName,
    tagline: cleanTagline,
    logoUrl: cleanLogo,
    address: cleanAddress,
    phone: cleanPhone,
    email: cleanEmail,
    taxRegNo: cleanTax,
    currencySymbol: cleanSymbol,
    currency: cleanCurrency,
    updatedAt: serverTimestamp(),
  });

  addAuditLogToBatch(batch, {
    businessId: business.id,
    actor,
    entityType: 'business',
    entityId: business.id,
    entityLabel: `${cleanName} · Branding Profile`,
    action: 'UPDATE',
    oldValues: {
      name: business.name,
      tagline: business.tagline || '',
      logoUpdated: Boolean(business.logoUrl),
      address: business.address || '',
      phone: business.phone || '',
      email: business.email || '',
      taxRegNo: business.taxRegNo || '',
      currencySymbol: business.currencySymbol,
    },
    newValues: {
      name: cleanName,
      tagline: cleanTagline,
      logoUpdated: Boolean(cleanLogo),
      address: cleanAddress,
      phone: cleanPhone,
      email: cleanEmail,
      taxRegNo: cleanTax,
      currencySymbol: cleanSymbol,
    },
    note: 'Updated business branding and invoice identity settings',
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `businesses/${business.id}`);
  }
}

export async function updateRolePermissions(params: {
  roleKey: AssignableRoleKey;
  label: string;
  description?: string;
  permissions: RolePermissionsMap;
  actor: UserProfile;
  businessId: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.set(doc(db, 'roles', params.roleKey), {
    roleKey: params.roleKey,
    label: params.label,
    description: params.description || '',
    permissions: params.permissions,
    updatedAt: serverTimestamp(),
  });
  addAuditLogToBatch(batch, {
    businessId: params.businessId || 'system',
    actor: params.actor,
    entityType: 'role',
    entityId: params.roleKey,
    entityLabel: params.label,
    action: 'UPDATE',
    newValues: { permissions: params.permissions },
    note: `Updated permission matrix for ${params.label}`,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `roles/${params.roleKey}`);
  }
}

export async function updateUserRole(params: {
  targetUser: UserProfile;
  roleKey: AssignableRoleKey;
  department: string;
  isActive: boolean;
  actor: UserProfile;
  businessId: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'user_profiles', params.targetUser.uid), {
    roleKey: params.roleKey,
    department: params.department.slice(0, 80),
    isActive: params.isActive,
    updatedAt: serverTimestamp(),
  });
  addAuditLogToBatch(batch, {
    businessId: params.businessId || 'system',
    actor: params.actor,
    entityType: 'user_profile',
    entityId: params.targetUser.uid,
    entityLabel: params.targetUser.displayName,
    action: 'UPDATE',
    oldValues: {
      roleKey: params.targetUser.roleKey,
      isActive: params.targetUser.isActive,
    },
    newValues: {
      roleKey: params.roleKey,
      isActive: params.isActive,
    },
    note: `Changed employee role to ${params.roleKey}`,
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `user_profiles/${params.targetUser.uid}`);
  }
}

// Explicit user-triggered workspace bootstrap (<= 10 docs total)
export async function seedStarterWorkspace(actor: UserProfile): Promise<void> {
  const printBizId = 'biz-apex-press';
  const retailBizId = 'biz-metro-retail';
  const printTpl = BUSINESS_TEMPLATES.printing_press;
  const retailTpl = BUSINESS_TEMPLATES.retail_wholesale;

  try {
    const [printSnap, retailSnap, counterSnap, ord1Snap] = await Promise.all([
      getDoc(doc(db, 'businesses', printBizId)),
      getDoc(doc(db, 'businesses', retailBizId)),
      getDoc(COUNTER_DOC_REF()),
      getDoc(doc(db, 'orders', 'ord-sample-1001')),
    ]);

    const batch = writeBatch(db);
    let batchHasWrites = false;

    // 1. Default Roles (5 docs)
    for (const role of DEFAULT_ROLE_CONFIGS) {
      batch.set(doc(db, 'roles', role.roleKey), {
        roleKey: role.roleKey,
        label: role.label,
        description: role.description,
        permissions: role.permissions,
        updatedAt: serverTimestamp(),
      });
      batchHasWrites = true;
    }

    // 2. Primary Printing Press Business (create only if absent to preserve createdAt)
    if (!printSnap.exists()) {
      batch.set(doc(db, 'businesses', printBizId), {
        ...printTpl,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batchHasWrites = true;
    }

    // 3. Secondary Retail Business
    if (!retailSnap.exists()) {
      batch.set(doc(db, 'businesses', retailBizId), {
        ...retailTpl,
        createdBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batchHasWrites = true;
    }

    // 4. Counter starting at 1004
    if (!counterSnap.exists()) {
      batch.set(COUNTER_DOC_REF(), {
        nextSequence: 1004,
        updatedAt: serverTimestamp(),
      });
      batchHasWrites = true;
    }

    if (batchHasWrites) {
      await batch.commit();
    }

    // Skip sample orders if already seeded
    if (ord1Snap.exists()) {
      return;
    }

    // Create 3 realistic Printing Press starter orders with audit trail
    const ordersBatch = writeBatch(db);

    const ord1Id = 'ord-sample-1001';
    const cost1: CostBreakdown = {
      designCharge: 800,
      plateSetupCharge: 1200,
      printMaterialCost: 4500,
      finishingCost: 1400,
      deliveryCharge: 150,
      discount: 250,
    };
    const total1 = calculateCostTotal(cost1);
    ordersBatch.set(doc(db, 'orders', ord1Id), {
      businessId: printBizId,
      businessType: 'printing_press',
      orderCode: '#ORD-2026-1001',
      jobTitle: 'Executive Foil Visiting Cards',
      customerName: 'Rahman Holdings Ltd.',
      customerPhone: '+880 1711-230456',
      customerAddress: 'Gulshan-2, Dhaka 1212',
      customFields: {
        printCategory: 'Visiting Card',
        sizeDimensions: '3.5 × 2 in',
        paperType: 'Art Card',
        gsm: 350,
        colorMode: 'CMYK',
        sides: 'Double Side',
        quantity: 2000,
        finishingOptions: ['Lamination', 'Foil Stamping', 'Spot UV'],
      },
      costBreakdown: cost1,
      totalAmount: total1,
      paidAmount: 0,
      dueAmount: total1,
      paymentStatus: 'unpaid',
      workflowStage: 'Ready',
      proofStatus: 'approved',
      designFileUrl: '',
      estimatedDeliveryDate: '2027-01-04',
      assignedToUid: actor.uid,
      assignedToName: actor.displayName,
      notes: 'Gold foil edge finish approved by client director.',
      deleteRequested: false,
      createdBy: actor.uid,
      createdByName: actor.displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const ord2Id = 'ord-sample-1002';
    const cost2: CostBreakdown = {
      designCharge: 2500,
      plateSetupCharge: 3200,
      printMaterialCost: 18000,
      finishingCost: 4200,
      deliveryCharge: 400,
      discount: 800,
    };
    const total2 = calculateCostTotal(cost2);
    ordersBatch.set(doc(db, 'orders', ord2Id), {
      businessId: printBizId,
      businessType: 'printing_press',
      orderCode: '#ORD-2026-1002',
      jobTitle: 'Annual Product Catalog (32 Pages)',
      customerName: 'Nordic Living Dhaka',
      customerPhone: '+880 1819-442100',
      customerAddress: 'Banani Road 11, Dhaka',
      customFields: {
        printCategory: 'Book/Catalog',
        sizeDimensions: 'A4 (8.27 × 11.69 in)',
        paperType: 'Matte',
        gsm: 170,
        colorMode: 'CMYK',
        sides: 'Double Side',
        quantity: 500,
        finishingOptions: ['Binding', 'Lamination'],
      },
      costBreakdown: cost2,
      totalAmount: total2,
      paidAmount: 0,
      dueAmount: total2,
      paymentStatus: 'unpaid',
      workflowStage: 'Printing',
      proofStatus: 'approved',
      designFileUrl: '',
      estimatedDeliveryDate: '2027-01-08',
      assignedToUid: actor.uid,
      assignedToName: actor.displayName,
      notes: 'Perfect bound matte cover 300 GSM, inner pages 170 GSM.',
      deleteRequested: false,
      createdBy: actor.uid,
      createdByName: actor.displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const ord3Id = 'ord-sample-1003';
    const cost3: CostBreakdown = {
      designCharge: 1200,
      plateSetupCharge: 2400,
      printMaterialCost: 12000,
      finishingCost: 3000,
      deliveryCharge: 250,
      discount: 0,
    };
    const total3 = calculateCostTotal(cost3);
    ordersBatch.set(doc(db, 'orders', ord3Id), {
      businessId: printBizId,
      businessType: 'printing_press',
      orderCode: '#ORD-2026-1003',
      jobTitle: 'Rigid Perfume Gift Box Packaging',
      customerName: 'Aurelia Botanics',
      customerPhone: '+880 1912-883321',
      customerAddress: 'Dhanmondi 27, Dhaka',
      customFields: {
        printCategory: 'Box Packaging',
        sizeDimensions: '120 × 65 × 160 mm',
        paperType: 'Kraft Board',
        gsm: 400,
        colorMode: 'Pantone',
        sides: 'Single Side',
        quantity: 1000,
        finishingOptions: ['Die-Cut', 'Foil Stamping', 'Lamination'],
      },
      costBreakdown: cost3,
      totalAmount: total3,
      paidAmount: 0,
      dueAmount: total3,
      paymentStatus: 'unpaid',
      workflowStage: 'Design & Proof',
      proofStatus: 'pending',
      designFileUrl: '',
      estimatedDeliveryDate: '2027-01-14',
      assignedToUid: actor.uid,
      assignedToName: actor.displayName,
      notes: 'Awaiting Pantone 871C metallic proof sign-off.',
      deleteRequested: false,
      createdBy: actor.uid,
      createdByName: actor.displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    ordersBatch.set(doc(db, 'job_assignments', 'job-sample-1002'), {
      businessId: printBizId,
      orderId: ord2Id,
      orderCode: '#ORD-2026-1002',
      jobTitle: 'Annual Product Catalog (32 Pages)',
      assigneeUid: actor.uid,
      assigneeName: actor.displayName,
      stage: 'Printing',
      priority: 'high',
      dueDate: '2027-01-08',
      status: 'in_progress',
      notes: 'Run cover plates on Heidelberg 4-color press first.',
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    ordersBatch.set(doc(db, 'audit_logs', 'aud-sample-init'), {
      businessId: printBizId,
      userId: actor.uid,
      userName: actor.displayName,
      entityType: 'business',
      entityId: printBizId,
      entityLabel: printTpl.name,
      action: 'CREATE',
      newValues: {
        businessesCreated: [printTpl.name, retailTpl.name],
        starterOrders: ['#ORD-2026-1001', '#ORD-2026-1002', '#ORD-2026-1003'],
      },
      note: 'Initialized FlexiLedger OMS workspace with Printing Press and Retail profiles',
      createdAt: serverTimestamp(),
    });

    await ordersBatch.commit();

    // Atomically record starter payments so parent paidAmount updates satisfy Firestore rules
    const payBatch = writeBatch(db);
    payBatch.set(doc(db, 'orders', ord1Id, 'payments', 'pay-sample-1001'), {
      orderId: ord1Id,
      orderCode: '#ORD-2026-1001',
      businessId: printBizId,
      amount: total1,
      method: 'bank_transfer',
      transactionId: 'EBL-2026-99104',
      receivedByUid: actor.uid,
      receivedByName: actor.displayName,
      note: 'Full settlement on proof approval',
      createdAt: serverTimestamp(),
    });
    payBatch.update(doc(db, 'orders', ord1Id), {
      paidAmount: total1,
      dueAmount: 0,
      paymentStatus: 'paid',
      updatedAt: serverTimestamp(),
    });

    const partialAmt = 15000;
    const partialState = calculatePaymentState(total2, partialAmt);
    payBatch.set(doc(db, 'orders', ord2Id, 'payments', 'pay-sample-1002'), {
      orderId: ord2Id,
      orderCode: '#ORD-2026-1002',
      businessId: printBizId,
      amount: partialAmt,
      method: 'bkash',
      transactionId: 'BKX904821LA',
      receivedByUid: actor.uid,
      receivedByName: actor.displayName,
      note: 'Advance deposit before plate setup',
      createdAt: serverTimestamp(),
    });
    payBatch.update(doc(db, 'orders', ord2Id), {
      paidAmount: partialState.paidAmount,
      dueAmount: partialState.dueAmount,
      paymentStatus: partialState.paymentStatus,
      updatedAt: serverTimestamp(),
    });

    payBatch.set(doc(db, 'audit_logs', 'aud-sample-payments'), {
      businessId: printBizId,
      userId: actor.uid,
      userName: actor.displayName,
      entityType: 'payment',
      entityId: ord2Id,
      entityLabel: '#ORD-2026-1002 · Advance Deposit',
      action: 'PAYMENT_ADDED',
      oldValues: { paidAmount: 0, paymentStatus: 'unpaid' },
      newValues: {
        paidAmount: partialState.paidAmount,
        dueAmount: partialState.dueAmount,
        paymentStatus: partialState.paymentStatus,
        method: 'bkash',
        transactionId: 'BKX904821LA',
      },
      note: 'Recorded advance deposit for Annual Product Catalog',
      createdAt: serverTimestamp(),
    });

    await payBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'workspace_seed');
  }
}
