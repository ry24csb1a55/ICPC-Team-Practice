const getToken = () => localStorage.getItem('token');

const headers = () => ({
  'Content-Type': 'application/json',
  ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
});

async function request(method, url, body) {
  const res = await fetch(`/api${url}`, {
    method,
    headers: headers(),
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

export const api = {
  auth: {
    register: (body) => request('POST', '/auth/register', body),
    login: (body) => request('POST', '/auth/login', body),
    me: () => request('GET', '/auth/me'),
  },
  rooms: {
    create: (body) => request('POST', '/rooms', body),
    join: (roomId) => request('POST', `/rooms/${roomId}/join`),
    leave: (roomId) => request('POST', `/rooms/${roomId}/leave`),
    get: (roomId) => request('GET', `/rooms/${roomId}`),
    myRooms: () => request('GET', '/rooms'),
  },
  execute: {
    run: (body) => request('POST', '/execute', body),
  }
};
