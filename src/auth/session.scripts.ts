export const CREATE_SESSION_LUA = `
redis.call('HSET', KEYS[1], 'id', ARGV[1], 'username', ARGV[2])
redis.call('EXPIRE', KEYS[1], tonumber(ARGV[3]))
return 1
`;

export const GET_SESSION_LUA = `
return redis.call('HMGET', KEYS[1], 'id', 'username')
`;

export const DESTROY_SESSION_LUA = `
return redis.call('DEL', KEYS[1])
`;
