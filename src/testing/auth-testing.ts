//PARA TESTING
import { AuthService } from '../app/services/auth.service';
import { Role } from '../app/models';

/** AuthService simulado para las pruebas que solo dependen de los roles del usuario. */
export const provideAuthRoles = (roles: Role[] = ['ADMIN']) => ({
  provide: AuthService,
  useValue: {
    hasRole: (role: Role) => roles.includes(role),
    hasAnyRole: (...r: Role[]) => r.some((x) => roles.includes(x)),
  },
});
