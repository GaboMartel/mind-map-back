import { AccessControlService } from './access-control.service';
import { PrismaService } from '../../modules/prisma/prisma.service';

describe('AccessControlService', () => {
  const findMap = jest.fn();
  const prisma = {
    client: {
      mindMap: { findUnique: findMap },
    },
  } as unknown as PrismaService;
  const service = new AccessControlService(prisma);

  beforeEach(() => findMap.mockReset());

  it('inherits editor permission from a teacher course membership', async () => {
    findMap.mockResolvedValue({
      status: 'active',
      ownerId: 'owner',
      members: [],
      workspace: { createdBy: 'owner', memberships: [] },
      course: { memberships: [{ role: 'teacher' }] },
    });

    await expect(service.mapPermission('teacher', 'map')).resolves.toBe(
      'editor',
    );
  });

  it('rejects a user without an explicit or inherited permission', async () => {
    findMap.mockResolvedValue({
      status: 'active',
      ownerId: 'owner',
      members: [],
      workspace: { createdBy: 'owner', memberships: [] },
      course: null,
    });

    await expect(
      service.mapPermission('stranger', 'map'),
    ).rejects.toMatchObject({
      code: 'MAP_FORBIDDEN',
      statusCode: 403,
    });
  });

  it('blocks editor writes while the teacher locks the map', async () => {
    findMap
      .mockResolvedValueOnce({
        status: 'active',
        ownerId: 'owner',
        members: [{ permission: 'editor' }],
        workspace: { createdBy: 'owner', memberships: [] },
        course: null,
      })
      .mockResolvedValueOnce({ editingLocked: true, ownerId: 'owner' });

    await expect(
      service.requireMapEditable('student', 'map'),
    ).rejects.toMatchObject({
      code: 'MAP_EDITING_LOCKED',
      statusCode: 423,
    });
  });
});
