import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../entities/user.entity.js';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  findByEmail(email: string) {
    return this.users.findOneBy({ email: email.toLowerCase() });
  }

  findById(id: string) {
    return this.users.findOneBy({ id });
  }

  create(email: string, passwordHash: string, isDemo = false) {
    return this.users.save(this.users.create({ email: email.toLowerCase(), passwordHash, isDemo }));
  }
}
