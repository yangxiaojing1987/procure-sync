export interface DemandNotifyPayload {
  action: 'SUBMITTED' | 'APPROVED' | 'REJECTED';
  demandNo: string;
  title: string;
  requesterName: string;
  deptName: string;
  totalAmount: string;
  statusText: string;
  operatorName: string;
  occurredAt: Date;
}
